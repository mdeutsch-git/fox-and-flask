import { useEffect, useRef, useState } from "react";
import {
  cabinetOf,
  exact,
  profile,
  restoreDevice,
  seed,
  validCabinet,
  validProfile,
  type Bar,
  type Cabinet,
  type Profile,
} from "./model";
import type { Session } from "./auth";

const url = "/.netlify/functions/bar";
const localKey = "fox.device.v2";
type Member = { email: string; id: string; sync: boolean };
type Scope = "cabinet" | "personal";
const clean = { cabinet: false, personal: false };
const localOnly: Bar = {
  stock: [],
  list: [],
  imports: [],
  people: [profile("Member")],
};

async function membershipError(response: Response) {
  if (response.status === 401) return "Session expired. Sign in again.";
  // Use only known error codes. Proxies may return HTML or internal details.
  const body = await response.json().catch(() => null);
  if (response.status === 403) {
    switch (body?.code) {
      case "google_claims":
        return "Auth0 didn’t send verified Google account details. Ask the owner to check the Post Login Action, then sign out and sign in again.";
      case "email_not_approved":
        return "This Google email isn’t on the household list. Sign out and choose an approved account, or ask the owner to check BAR_EMAILS in Netlify.";
      case "binding_changed":
        return "This sign-in conflicts with an existing membership. Ask the owner to review the original account before switching to Google.";
      case "site_origin":
        return "Open the household site directly and sign in again.";
      default:
        return "Household access was denied. Ask the owner to check the Auth0 Post Login Action and the approved email list.";
    }
  }
  if (response.status === 503) {
    switch (body?.code) {
      case "auth_config":
        return "Household sign-in is misconfigured. Check the Netlify bar function log for missing or invalid settings.";
      case "signing_keys":
        return "The household service couldn’t load Auth0 signing keys. Retry in a moment.";
      case "database_config":
        return "The household database isn’t connected. Check the Netlify database for this deploy.";
      case "database_schema":
        return "The household database is missing a table or column. Check the Netlify migration for this deploy.";
      case "database_unavailable":
        return "The household database couldn’t verify membership. Retry in a moment or check database availability in Netlify.";
    }
  }
  return `Could not verify membership (HTTP ${response.status}). Retry or check the Netlify bar function.`;
}

function load() {
  try {
    const stored =
      localStorage.getItem(localKey) ?? localStorage.getItem("fox");
    if (stored) return restoreDevice(JSON.parse(stored));
  } catch {}
  return seed;
}

export function useCabinet(
  session: Session,
  notify: (message: string) => void,
  openPicker: () => void,
) {
  const [local, setLocal] = useState(load);
  const [selected, switchTo] = useState(0);
  const [member, setMember] = useState<Member>();
  const [cloud, setCloud] = useState<Bar>();
  const [rev, setRev] = useState({ cabinet: 0, personal: 0 });
  const [changes, setChanges] = useState(clean);
  const [busy, setBusy] = useState(false);
  const [pendingStock, setPendingStock] = useState<Cabinet>();
  const [writingStock, setWritingStock] = useState(false);
  const [message, msg] = useState("");
  const lock = useRef(false);
  const [controller] = useState(() => new AbortController());
  const dirty = !!pendingStock || changes.cabinet || changes.personal;
  const bar = cloud ?? local;
  const index = cloud ? 0 : selected;
  const person = bar.people[index];

  async function request(path: string, init: RequestInit = {}) {
    if (!session.token) throw Error("Sign in to continue.");
    const token = await session.token().catch(() => {
      throw Error("Session expired. Export any edits and sign in again.");
    });
    controller.signal.throwIfAborted();
    return fetch(path, {
      ...init,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: init.signal
        ? AbortSignal.any([controller.signal, init.signal])
        : controller.signal,
      headers: { ...init.headers, Authorization: "Bearer " + token },
    });
  }

  async function run(action: () => Promise<void>) {
    if (lock.current || pendingStock)
      return notify("Wait for the current operation to finish.");
    lock.current = true;
    setBusy(true);
    msg("");
    try {
      await action();
    } catch (error) {
      msg(
        error instanceof Error ? error.message : "Unable to complete request.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function update(patch: Partial<Bar>, success?: string) {
    if (lock.current) {
      notify("Wait for the current operation to finish.");
      return false;
    }
    const next = { ...bar, ...patch };
    if (cloud) {
      setCloud(next);
      setChanges({
        cabinet:
          changes.cabinet ||
          !!(patch.stock || patch.list || patch.imports || patch.overrides),
        personal: changes.personal || !!patch.people,
      });
    } else {
      setLocal(next);
      try {
        localStorage.setItem(localKey, JSON.stringify(next));
      } catch {
        notify("Storage unavailable. Export a backup before closing.");
        return true;
      }
    }
    if (success) notify(success);
    return true;
  }
  function edit(patch: Partial<Profile>, success?: string) {
    return update(
      {
        people: bar.people.map((p, i) =>
          i === index ? { ...p, ...patch } : p,
        ),
      },
      success,
    );
  }

  function changeStock(stock: string[], list: string[]) {
    // Never publish a pending recipe, shopping edit or backup restore as a
    // side effect of tapping an ingredient. Keep those edits for manual save.
    if (!cloud || !member?.sync || changes.cabinet || lock.current)
      return update({ stock, list });
    const next = { ...cloud, stock, list };
    setCloud(next);
    setPendingStock(cabinetOf(next));
    msg("");
    return true;
  }

  async function checkMember() {
    const response = await request(url + "?membership").catch((error) => {
      if (error instanceof TypeError)
        throw Error(
          "Could not reach the household service. Check your connection and retry.",
        );
      throw error;
    });
    if (!response.ok) throw Error(await membershipError(response));
    const data = await response.json();
    if (
      !data?.id ||
      !data.email ||
      typeof data.sync !== "boolean" ||
      (member && data.id !== member.id)
    )
      throw Error("Membership changed. Sign out and try again.");
    return data as Member;
  }
  async function refresh(scan = false) {
    const verified = await checkMember();
    if (verified.sync) {
      const response = await request(url);
      if (!response.ok)
        throw Error("Could not load the shared cabinet. Retry when online.");
      const { cabinet, personal } = await response.json();
      if (
        !validCabinet(cabinet?.data) ||
        !validProfile(personal?.data, true) ||
        !Number.isInteger(cabinet.rev) ||
        !Number.isInteger(personal.rev)
      )
        throw Error("Invalid shared data.");
      setCloud({ ...cabinet.data, people: [personal.data] });
      setRev({ cabinet: cabinet.rev, personal: personal.rev });
      msg("Shared cabinet loaded.");
    } else {
      setCloud(localOnly);
      msg("Sync is off. Export your session before leaving.");
    }
    setMember(verified);
    setChanges(clean);
    if (scan) openPicker();
  }
  function startScan() {
    if (!session.token) return session.login?.(true);
    return run(async () => {
      if (!member) return refresh(true);
      const current = await checkMember();
      if (current.sync !== member.sync)
        throw Error("Sync settings changed. Export edits and refresh.");
      openPicker();
    });
  }
  async function write(scope: Scope, data: Cabinet | Profile) {
    const response = await request(url, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope, rev: rev[scope], data }),
    });
    if (response.status === 409)
      throw Error(
        "Newer " +
          scope +
          " changes on another device. Your edits are still here. Export them, refresh, then review before reapplying.",
      );
    if (!response.ok)
      throw Error(
        "Could not save " +
          scope +
          " changes. Export your edits before retrying.",
      );
    const result = await response.json();
    if (result.rev !== rev[scope] + 1)
      throw Error("Unexpected revision. Review changes before retrying.");
    setRev((prev) => ({ ...prev, [scope]: result.rev }));
  }

  // Serialize writes against the last acknowledged revision. Taps during a
  // request replace the waiting snapshot without changing the one in flight.
  useEffect(() => {
    if (!pendingStock || writingStock || controller.signal.aborted) return;
    setWritingStock(true);
    void write("cabinet", pendingStock)
      .then(() => {
        setPendingStock((last) => (last === pendingStock ? undefined : last));
        msg("Stock saved.");
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setPendingStock(undefined);
        setChanges((prev) => ({ ...prev, cabinet: true }));
        msg(
          error instanceof Error && !(error instanceof TypeError)
            ? error.message
            : "Stock was not saved. Check your connection and save in Settings.",
        );
        notify("Stock not saved. Check Settings.");
      })
      .finally(() => setWritingStock(false));
  }, [pendingStock, writingStock]);

  async function save() {
    if (!cloud || !member?.sync) return;
    for (const scope of ["cabinet", "personal"] as Scope[]) {
      if (!changes[scope]) continue;
      await write(scope, scope === "cabinet" ? cabinetOf(cloud) : person);
      setChanges((prev) => ({ ...prev, [scope]: false }));
    }
    msg("Changes saved.");
  }

  const backup = member
    ? { owner: member.id, cabinet: cabinetOf(bar), personal: person }
    : local;
  async function restore(file: File) {
    if (lock.current || pendingStock) return;
    lock.current = true;
    setBusy(true);
    let data: Partial<Bar>;
    try {
      const json: unknown = JSON.parse(await file.text());
      if (member) {
        if (
          !exact(json, ["owner", "cabinet", "personal"]) ||
          json.owner !== member.id ||
          !validCabinet(json.cabinet) ||
          !validProfile(json.personal, true)
        )
          throw Error();
        data = { ...json.cabinet, people: [json.personal] };
      } else data = restoreDevice(json);
    } catch {
      notify("Invalid backup");
      return;
    } finally {
      lock.current = false;
      setBusy(false);
    }
    if (controller.signal.aborted) return;
    if (
      confirm(
        member
          ? "Replace the cabinet and your personal data with this backup? Review before saving."
          : "Replace this device’s cabinet and both local profiles?",
      )
    )
      update({ ...data, overrides: data.overrides }, "Backup restored");
  }
  useEffect(() => {
    if (session.token) void run(() => refresh(session.openScan));
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return {
    bar,
    person,
    member,
    index,
    switchTo,
    changes,
    dirty,
    busy: busy || !!pendingStock,
    savingStock: !!pendingStock,
    message: pendingStock ? "Saving stock…" : message,
    update,
    changeStock,
    edit,
    backup,
    restore,
    request,
    startScan,
    refresh: () => run(() => refresh()),
    save: () => run(save),
    logout: () => {
      controller.abort();
      setChanges(clean);
      void session.logout?.();
    },
  };
}
