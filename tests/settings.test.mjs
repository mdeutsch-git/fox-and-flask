import { before, test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { build } from "vite";
import { seed } from "../src/model.ts";

let bundle;
before(async () => {
  const result = await build({
    logLevel: "silent",
    define: { "import.meta.env.VITE_LOCAL": '""' },
    build: { write: false },
  });
  bundle = result.output.find(
    (file) => file.type === "chunk" && file.isEntry,
  ).code;
});

async function until(check) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await delay(10);
  }
  assert.ok(check(), "Timed out waiting for " + check.toString());
}

// Run the built app and its real Identity client with local HTTP fixtures.
async function openCabinet(
  t,
  { invite = false, load, rejectFirstLogin = false, previousWindow } = {},
) {
  const dom = new JSDOM('<div id="root"></div>', {
    url: "https://cabinet.test/" + (invite ? "#invite_token=test" : ""),
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  const w = dom.window;
  t.after(() => w.close());
  if (previousWindow) {
    for (const key of Object.keys(previousWindow.localStorage))
      w.localStorage.setItem(key, previousWindow.localStorage.getItem(key));
    for (const cookie of previousWindow.document.cookie
      .split("; ")
      .filter(Boolean))
      w.document.cookie = cookie;
  }
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  w.confirm = () => true;
  w.scrollTo = () => {};
  const shared = structuredClone(seed);
  shared.people[0].name = "Alex";
  shared.people[1].name = "Sam";
  const requests = [];
  let loginAttempts = 0;
  const user = { id: "fixture", email: "member@example.test" };
  const tokens = {
    access_token:
      "fixture." +
      btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })) +
      ".fixture",
    refresh_token: "fixture",
    expires_in: 3600,
    token_type: "bearer",
  };
  w.fetch = async (url, options = {}) => {
    const route = new URL(url, w.location).pathname.split("/").at(-1);
    requests.push(route);
    switch (route) {
      case "verify":
        return Response.json(tokens);
      case "token":
        return ++loginAttempts === 1 && rejectFirstLogin
          ? Response.json({}, { status: 400 })
          : Response.json(tokens);
      case "user":
        return Response.json(user);
      case "logout":
        return new Response(null, { status: 204 });
      case "bar": {
        if (!w.document.cookie.includes("nf_jwt="))
          return Response.json({}, { status: 403 });
        if (options.method === "PUT") return Response.json({ rev: 2 });
        return load ? load(shared) : Response.json({ rev: 1, data: shared });
      }
      default:
        throw Error("Unexpected route " + route);
    }
  };
  const find = (selector) => w.document.querySelector(selector);
  const button = (text) =>
    [...w.document.querySelectorAll("button")].find(
      (el) => el.textContent.trim() === text,
    );
  const name = () => find("input[maxlength]");
  const status = () => find("[role=status]")?.textContent;
  const exported = () =>
    JSON.parse(decodeURIComponent(find("a[download]").href.split(",")[1]));
  function submit() {
    const email = find('[name="email"]');
    if (email) email.value = user.email;
    find('[name="password"]').value = "example password";
    find("form").requestSubmit();
  }
  function restore(data) {
    const input = find("input[type=file]");
    Object.defineProperty(input, "files", {
      configurable: true,
      value: [{ text: async () => JSON.stringify(data) }],
    });
    input.dispatchEvent(new w.Event("change", { bubbles: true }));
  }
  w.eval(bundle);
  await until(() => find("button.profile"));
  if (!invite) find("button.profile").click();
  await until(() => (find("form") || button("Sign out")) && !name().disabled);
  return { w, find, button, name, status, exported, submit, restore, requests };
}

test("a fresh invitation authenticates the first cabinet request", async (t) => {
  const app = await openCabinet(t, { invite: true });
  app.submit();
  await until(() => app.status() === "Shared cabinet loaded.");
  assert.deepEqual(app.requests, ["verify", "user", "token", "user", "bar"]);
  assert.equal(app.w.location.hash, "");
  assert.equal(app.name().value, "Alex");
});

test("an accepted invitation can recover from a failed login", async (t) => {
  const app = await openCabinet(t, { invite: true, rejectFirstLogin: true });
  app.submit();
  await until(() => app.button("Sign in") && app.status());
  assert.match(app.status(), /invitation accepted/i);
  assert.equal(app.w.location.hash, "");
  assert.equal(app.requests.includes("bar"), false);
  app.submit();
  await until(() => app.status() === "Shared cabinet loaded.");
  assert.equal(app.requests.filter((route) => route === "verify").length, 1);
});

test("profile names follow the cabinet and refresh preserves the selected person", async (t) => {
  let revision = 0;
  const app = await openCabinet(t, {
    load(data) {
      if (++revision === 2) data.people[1].name = "Sam Lee";
      return Response.json({ data, rev: revision });
    },
  });
  assert.equal(app.name().value, "Host");
  app.submit();
  await until(() => app.status() === "Shared cabinet loaded.");
  assert.equal(app.name().value, "Alex");
  app.name().focus();
  app.name().blur();
  await delay(0);
  assert.equal(app.exported().people[0].name, "Alex");
  assert.ok(app.button("Save changes").disabled);
  app.button("Sam").click();
  await until(() => app.name().value === "Sam");
  app.button("Refresh").click();
  await until(() => app.name().value === "Sam Lee" && !app.name().disabled);
  app.name().focus();
  app.name().value = "Jamie";
  app.name().blur();
  await until(() => app.exported().people[1].name === "Jamie");
  assert.equal(app.exported().people[0].name, "Alex");
  app.button("Sign out").click();
  await until(() => app.button("Sign in"));
  assert.equal(app.name().value, app.exported().people[1].name);
  const backup = structuredClone(seed);
  backup.people[1].name = "Taylor";
  app.restore(backup);
  await until(() => app.exported().people[1].name === "Taylor");
  assert.equal(app.name().value, "Taylor");
  const invalid = structuredClone(backup);
  invalid.people[1].name = "Invalid";
  invalid.people[1].ratings = [];
  app.restore(invalid);
  await until(() => app.find(".toast")?.textContent === "Invalid backup");
  assert.deepEqual(app.exported(), backup);
});

test("a failed initial load allows retry and sign-out", async (t) => {
  const retry = Promise.withResolvers();
  let reads = 0;
  const app = await openCabinet(t, {
    load: () =>
      ++reads === 1 ? Response.json({}, { status: 503 }) : retry.promise,
  });
  app.submit();
  await until(() => app.status() && app.button("Retry shared cabinet"));
  assert.ok(app.w.document.cookie.includes("nf_jwt="));
  app.button("Retry shared cabinet").click();
  await until(() => reads === 2 && app.button("Sign out").disabled);
  retry.resolve(Response.json({}, { status: 503 }));
  await until(() => !app.button("Sign out").disabled);
  app.button("Sign out").click();
  await until(() => app.button("Sign in"));
  assert.equal(app.w.document.cookie.includes("nf_jwt="), false);
  assert.equal(app.w.localStorage.getItem("gotrue.user"), null);
  const reopened = await openCabinet(t, { previousWindow: app.w });
  assert.ok(reopened.button("Sign in"));
  assert.equal(reopened.requests.includes("bar"), false);
});

test("an existing session can retry a failed load after a reload", async (t) => {
  const first = await openCabinet(t);
  first.submit();
  await until(() => first.status() === "Shared cabinet loaded.");
  let reads = 0;
  const reopened = await openCabinet(t, {
    previousWindow: first.w,
    load: (data) =>
      ++reads === 1
        ? Response.json({}, { status: 503 })
        : Response.json({ data, rev: 1 }),
  });
  await until(
    () =>
      reopened.button("Retry shared cabinet") &&
      !reopened.button("Sign out").disabled,
  );
  reopened.button("Retry shared cabinet").click();
  await until(() => reopened.status() === "Shared cabinet loaded.");
  assert.equal(reopened.name().value, "Alex");
  assert.ok(reopened.button("Sign out"));
});

test("a blocked shopping list edit preserves the warning and the original data", async (t) => {
  const pending = Promise.withResolvers();
  let reads = 0;
  const app = await openCabinet(t, {
    load: (data) =>
      ++reads === 1 ? Response.json({ data, rev: 1 }) : pending.promise,
  });
  app.submit();
  await until(() => app.status() === "Shared cabinet loaded.");
  app.button("Refresh").click();
  await until(() => reads === 2);
  app.find("button.close").click();
  app.button("View recipe").click();
  await until(() => app.button("Add missing to shopping list"));
  app.button("Add missing to shopping list").click();
  await until(() => app.find("dialog .toast"));
  assert.match(app.find("dialog .toast").textContent, /wait/i);
  pending.resolve(Response.json({ data: seed, rev: 1 }));
  app.find("button.close").click();
  app.find("button.profile").click();
  await until(() => app.button("Refresh") && !app.button("Refresh").disabled);
  assert.deepEqual(app.exported().list, []);
});

test("a local storage failure keeps its warning and allows export", async (t) => {
  const app = await openCabinet(t);
  Object.defineProperty(app.w, "localStorage", {
    get() {
      throw Error("Storage unavailable");
    },
  });
  const backup = structuredClone(seed);
  backup.people[0].name = "Recoverable";
  app.restore(backup);
  await until(() => app.exported().people[0].name === "Recoverable");
  assert.match(app.find("dialog .toast").textContent, /Storage unavailable/);
});
