import { before, test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { build } from "vite";
import { profile, seed } from "../src/model.ts";

let bundle;
before(async () => {
  const result = await build({
    logLevel: "silent",
    define: {
      "import.meta.env.VITE_LOCAL": '""',
      "import.meta.env.VITE_AUTH0_DOMAIN": '"tenant.test"',
      "import.meta.env.VITE_AUTH0_CLIENT_ID": '"spa"',
      "import.meta.env.VITE_AUTH0_AUDIENCE": '"https://cabinet.test/api"',
    },
    plugins: [
      {
        name: "mock-hosted-login",
        enforce: "pre",
        resolveId(id) {
          if (id === "@auth0/auth0-react") return "\0mock-auth";
        },
        load(id) {
          if (id === "\0mock-auth")
            return `
          import {useState,useEffect,createContext,createElement,useContext} from "react";
          const auth=createContext(null);
          export function Auth0Provider(props) {
            const [ready,setReady] = useState(false);
            useEffect(()=>{
              if(window.callback) props.onRedirectCallback(window.callback);
              setReady(true);
            },[]);
            const context={...window.auth,isLoading:!ready,isAuthenticated:ready && window.auth.isAuthenticated};
            window.provider=props;
            return createElement(auth.Provider,{value:context},props.children);
          }
          export function useAuth0(){return useContext(auth);}
        `;
        },
      },
    ],
    build: { write: false },
  });
  bundle = result.output.find(
    (file) => file.type === "chunk" && file.isEntry,
  ).code;
});

async function until(check) {
  for (let i = 0; i < 150; i++) {
    if (check()) return;
    await delay(10);
  }
  assert.ok(check(), "Timed out waiting for " + check.toString());
}

async function openCabinet(
  t,
  {
    signed = false,
    resume = false,
    callback,
    error,
    load,
    device,
    sync = true,
    approved = true,
    membership,
    save,
    upload,
    online = true,
  } = {},
) {
  const dom = new JSDOM('<div id="root"></div>', {
    url:
      "https://cabinet.test/" +
      (callback
        ? "?code=sample&state=a"
        : error
          ? "?error=" +
            encodeURIComponent(error.error ?? "access_denied") +
            "&state=b"
          : ""),
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  const w = dom.window;
  t.after(() => w.close());
  Object.defineProperty(w.crypto, "subtle", { value: crypto.subtle });
  Object.defineProperty(w.navigator, "onLine", { value: online });
  if (device) w.localStorage.fox = JSON.stringify(device);
  if (resume) w.sessionStorage.setItem("fox.resume.spa", "1");
  w.HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  w.HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  w.confirm = () => true;
  w.scrollTo = () => {};
  const requests = [],
    writes = [],
    logins = [],
    logouts = [],
    scans = [];
  w.callback = callback;
  w.auth = {
    user: { sub: "google-oauth2|one" },
    isAuthenticated: signed,
    error,
    loginWithRedirect: async (options) => logins.push(options),
    getAccessTokenSilently: async () => "fixture",
    logout: async (options) => logouts.push(options),
  };
  const shared = {
    cabinet: { rev: 1, data: { stock: [], list: [], imports: [] } },
    personal: {
      rev: 3,
      data: { ...profile("Alex"), notes: { "drink-001": "private" } },
    },
  };
  w.fetch = async (url, options) => {
    assert.equal(options.headers.Authorization, "Bearer fixture");
    assert.equal(options.cache, "no-store");
    assert.equal(options.credentials, "omit");
    requests.push(url.split("/").at(-1));
    if (url.endsWith("?membership")) {
      if (membership) return membership(w);
      return approved
        ? Response.json({ email: "first@example.test", id: "one", sync })
        : Response.json({}, { status: 403 });
    }
    if (url.endsWith("scan")) {
      scans.push(options);
      return upload(options);
    }
    if (options.method === "PUT") {
      const body = JSON.parse(options.body);
      writes.push(body);
      return save ? save(body) : Response.json({ rev: body.rev + 1 });
    }
    return load
      ? load(structuredClone(shared), options.signal)
      : Response.json(shared);
  };
  const find = (selector) => w.document.querySelector(selector);
  const button = (text) =>
    [...w.document.querySelectorAll("button")].find(
      (b) => b.textContent.trim() === text,
    );
  const name = () => find("input[maxlength]");
  const status = () => find("[role=status]")?.textContent;
  const exported = () =>
    JSON.parse(decodeURIComponent(find("a[download]").href.split(",")[1]));
  async function settings() {
    find("button.profile").click();
    await until(() => find("a[download]") && !name().disabled);
  }
  async function myBar() {
    button("My bar").click();
    await until(() => find(".stock button"));
  }
  function ingredient(name) {
    return [...w.document.querySelectorAll(".stock button")].find(
      (item) => item.querySelector("span").firstChild.textContent === name,
    );
  }
  async function addRecipe() {
    button("Explore").click();
    await until(() => button("Add recipe") && !button("Add recipe").disabled);
    button("Add recipe").click();
    await until(
      () => button("Enter manually") && !button("Enter manually").disabled,
    );
  }
  function changeFile(input, file) {
    Object.defineProperty(input, "files", {
      configurable: true,
      value: [file],
    });
    input.dispatchEvent(new w.Event("change", { bubbles: true }));
  }
  function restore(data) {
    changeFile(find('input[accept=".json"]'), {
      text: async () => JSON.stringify(data),
    });
  }
  async function choose() {
    w.URL.createObjectURL = () => "blob:device";
    w.URL.revokeObjectURL = () => {};
    w.Image = class {
      width = 3200;
      height = 2400;
      async decode() {}
    };
    w.HTMLCanvasElement.prototype.getContext = () => ({
      drawImage() {},
      fillRect() {},
    });
    w.HTMLCanvasElement.prototype.toDataURL = function (type) {
      assert.deepEqual(
        [this.width, this.height, type],
        [1600, 1200, "image/jpeg"],
      );
      return "data:image/jpeg;base64,/9j/AA==";
    };
    changeFile(find("input[capture]"), {});
    await until(() => button("Scan recipe"));
  }
  w.eval(bundle);
  await until(
    () =>
      (find("button.profile") || logins.length) &&
      w.provider &&
      !w.location.search,
  );
  if (signed) await until(() => requests.length);
  return {
    w,
    find,
    button,
    name,
    status,
    exported,
    restore,
    settings,
    myBar,
    ingredient,
    addRecipe,
    choose,
    requests,
    writes,
    logins,
    logouts,
    scans,
  };
}

test("Settings starts Google sign-in without requesting the photo picker", async (t) => {
  const a = await openCabinet(t);
  await a.settings();
  a.button("Continue with Google").click();
  assert.deepEqual(JSON.parse(JSON.stringify(a.logins)), [
    {
      authorizationParams: {
        connection: "google-oauth2",
        prompt: "select_account",
      },
      appState: {},
    },
  ]);
  assert.equal(a.requests.length, 0);
  const offline = await openCabinet(t, { online: false });
  await offline.settings();
  assert.ok(offline.button("Continue with Google").disabled);
});

test("a returning tab can retry a blocked SDK session check once without reopening Google or the picker", async (t) => {
  const a = await openCabinet(t, { resume: true });
  assert.equal(a.logins.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(a.logins[0])), {
    authorizationParams: { prompt: "none" },
  });
  assert.equal(a.w.sessionStorage.length, 0);
  assert.equal(a.requests.length, 0);
  assert.equal(a.find("input[capture]"), null);

  const expired = await openCabinet(t, {
    resume: true,
    error: { error: "login_required", message: "internal details" },
  });
  await until(() => expired.find("[role=alert]"));
  assert.match(
    expired.find("[role=alert]").textContent,
    /couldn’t be restored/,
  );
  assert.equal(expired.w.sessionStorage.length, 0);
  assert.equal(expired.logins.length, 0);
  await expired.settings();
  assert.ok(expired.button("Continue with Google"));

  const offline = await openCabinet(t, { resume: true, online: false });
  assert.equal(offline.logins.length, 0);
  await offline.myBar();
  assert.ok(offline.ingredient("Bourbon"));
});

test("an SDK-restored session rechecks membership and logout clears the non-sensitive tab marker", async (t) => {
  const a = await openCabinet(t, { signed: true, resume: true });
  await a.settings();
  assert.equal(a.logins.length, 0);
  assert.deepEqual(a.requests, ["bar?membership", "bar"]);
  assert.deepEqual({ ...a.w.sessionStorage }, { "fox.resume.spa": "1" });
  assert.equal(a.w.localStorage.length, 0);
  a.button("Sign out").click();
  await until(() => a.logouts.length === 1);
  assert.equal(a.w.sessionStorage.length, 0);
});

test("guests must sign in before choosing photos and only the open-scan action is passed to Auth0", async (t) => {
  const a = await openCabinet(t);
  await a.addRecipe();
  assert.equal(a.find("input[type=file]"), null);
  a.button("Continue with Google").click();
  assert.equal(
    JSON.stringify(a.logins),
    JSON.stringify([
      {
        authorizationParams: {
          connection: "google-oauth2",
          prompt: "select_account",
        },
        appState: { action: "open-scan" },
      },
    ]),
  );
  assert.equal(
    a.w.provider.authorizationParams.redirect_uri,
    "https://cabinet.test/",
  );
  assert.equal(a.w.provider.cacheLocation, "memory");
  assert.equal(a.w.provider.useRefreshTokens, true);
  assert.equal(a.requests.length, 0);
});

test("callback checks membership before the picker, keeps the photo local until confirmation and requires review", async (t) => {
  const pending = Promise.withResolvers();
  const a = await openCabinet(t, {
    signed: true,
    callback: { action: "open-scan", returnTo: "https://example.invalid/" },
    upload: () => pending.promise,
  });
  await until(() => a.find("input[capture]"));
  assert.equal(a.w.location.href, "https://cabinet.test/");
  assert.deepEqual(a.requests, ["bar?membership", "bar"]);
  await a.choose();
  assert.match(a.find("dialog").textContent, /Tetrate/);
  assert.equal(a.scans.length, 0);
  a.button("Scan recipe").click();
  a.button("Scan recipe").click();
  await until(() => a.scans.length === 1);
  pending.resolve(
    Response.json({
      name: "Test sour",
      photoId: 12,
      servings: 2,
      items: [{ q: 90, name: "Bourbon", unit: "ml" }],
      steps: ["Shake."],
    }),
  );
  await until(() => a.button("Save recipe"));
  assert.equal(a.find(".photo-preview img").getAttribute("src"), "/5.webp");
  await choosePhoto(a, 0);
  assert.equal(a.scans.length, 1);
  assert.equal(a.writes.length, 0);
  a.button("Save recipe").click();
  await until(() => a.find(".ingredient b"));
  assert.equal(a.find(".ingredient b").textContent, "45 ml");
  a.button("Edit recipe").click();
  await until(() => a.button("Cancel"));
  assert.equal(a.find("input[capture]"), null);
  assert.equal(a.find(".photo-preview img").getAttribute("src"), "/0.webp");
  typeValue(a, '[aria-label="Amount 1"]', "55");
  a.button("Save changes").click();
  await until(() => a.find(".ingredient b")?.textContent === "55 ml");
  assert.equal(a.scans.length, 1);
  a.find(".close").click();
  await a.settings();
  a.button("Save changes").click();
  await until(() => a.status() === "Changes saved.");
  assert.deepEqual(
    a.writes.map((x) => x.scope),
    ["cabinet"],
  );
  assert.equal(a.writes[0].data.imports.length, 1);
  assert.equal(a.writes[0].data.imports[0].name, "Test sour");
  assert.equal(a.writes[0].data.imports[0].photoId, 0);
  assert.equal(a.writes[0].data.imports[0].items[0].q, 55);
  assert.equal(JSON.stringify(a.writes).includes("private"), false);
  assert.equal(a.w.localStorage.length, 0);
});

test("missing Auth0 API access explains the failed sign-in without exposing the callback", async (t) => {
  const error = Object.assign(
    new Error(
      'Client "example-client" is not authorized to access resource server "https://example.invalid/api"',
    ),
    { error: "invalid_request" },
  );
  const a = await openCabinet(t, { error });
  await until(() => a.find("[role=alert]"));
  assert.match(a.find("[role=alert]").textContent, /User-Delegated Access/);
  assert.equal(a.w.location.search, "");
  await a.settings();
  assert.match(a.status(), /User-Delegated Access/);
  assert.doesNotMatch(
    a.w.document.body.textContent,
    /example-client|example\.invalid/,
  );
  assert.equal(a.logins.length, 0);
  assert.equal(a.requests.length, 0);
  a.button("Continue with Google").click();
  assert.equal(a.logins.length, 1);
});

test("a disabled Auth0 Google connection keeps manual entry available", async (t) => {
  const error = Object.assign(new Error("the connection is not enabled"), {
    error: "invalid_request",
  });
  const a = await openCabinet(t, { error });
  await until(() => a.find("[role=alert]"));
  assert.match(a.find("[role=alert]").textContent, /Google connection/);
  await a.addRecipe();
  assert.match(a.find("dialog").textContent, /Google connection/);
  assert.ok(a.button("Enter manually"));
  assert.equal(a.find("input[type=file]"), null);
  assert.equal(a.requests.length, 0);
  assert.equal(a.logins.length, 0);
});

test("cancelled sign-in and unapproved accounts retain guest access without redirect loops", async (t) => {
  const a = await openCabinet(t, { error: new Error("access_denied") });
  await until(() => a.find("[role=alert]"));
  assert.match(a.find("[role=alert]").textContent, /cancelled or failed/);
  assert.equal(a.w.location.search, "");
  assert.equal(a.logins.length, 0);
  await a.settings();
  a.button("Continue with Google").click();
  assert.equal(a.logins.length, 1);
  const b = await openCabinet(t, {
    signed: true,
    approved: false,
    callback: { action: "open-scan" },
  });
  await until(() => b.find("[role=alert]"));
  assert.equal(b.find("input[capture]"), null);
  assert.deepEqual(b.requests, ["bar?membership"]);
  await b.addRecipe();
  assert.ok(b.button("Enter manually"));
  assert.equal(b.find("input[capture]"), null);
});

test("membership errors distinguish service failures from connectivity without displaying raw responses", async (t) => {
  const failure =
    (code, status = 503) =>
    () =>
      Response.json({ code, error: "private details" }, { status });
  for (const [membership, expected] of [
    [failure("google_claims", 403), /Post Login Action/],
    [failure("email_not_approved", 403), /BAR_EMAILS/],
    [failure("binding_changed", 403), /existing membership/],
    [failure("site_origin", 403), /household site directly/],
    [failure("private details", 403), /Household access was denied/],
    [failure("auth_config"), /Netlify bar function log/],
    [failure("signing_keys"), /Auth0 signing keys/],
    [failure("database_config"), /database isn’t connected/],
    [failure("database_schema"), /missing a table or column/],
    [failure("database_unavailable"), /database availability/],
    [failure("private details"), /HTTP 503/],
    [() => new Response("private details", { status: 502 }), /HTTP 502/],
    [() => new Response(null, { status: 401 }), /Session expired/],
    [
      (w) => {
        throw new w.TypeError("private details");
      },
      /Check your connection/,
    ],
  ]) {
    const a = await openCabinet(t, {
      signed: true,
      callback: { action: "open-scan" },
      membership,
    });
    await until(() => a.find("[role=alert]"));
    const message = a.find("[role=alert]").textContent;
    assert.match(message, expected);
    assert.doesNotMatch(message, /private details|Retry when online/);
    assert.deepEqual(a.requests, ["bar?membership"]);
    assert.equal(a.find("input[capture]"), null);
  }
});

test("retrying after a membership outage loads the cabinet without another sign-in", async (t) => {
  let available = false;
  const a = await openCabinet(t, {
    signed: true,
    membership: () =>
      available
        ? Response.json({ id: "one", email: "first@example.test", sync: true })
        : Response.json({ code: "database_unavailable" }, { status: 503 }),
  });
  await until(() => a.button("Account settings"));
  a.button("Account settings").click();
  await until(() => a.button("Retry shared cabinet"));
  assert.match(a.status(), /database availability/);
  available = true;
  a.button("Retry shared cabinet").click();
  await until(() => a.button("Refresh"));
  assert.deepEqual(a.requests, ["bar?membership", "bar?membership", "bar"]);
  assert.equal(a.logins.length, 0);
  assert.equal(a.exported().owner, "one");
});

test("disabled sync still verifies membership, and scan failures leave manual entry available", async (t) => {
  const a = await openCabinet(t, {
    signed: true,
    sync: false,
    callback: { action: "open-scan" },
    upload: () =>
      Response.json(
        { error: "Try tomorrow" },
        { status: 429, headers: { "Retry-After": "60" } },
      ),
  });
  await until(() => a.find("input[capture]"));
  assert.deepEqual(a.requests, ["bar?membership"]);
  await a.choose();
  a.button("Scan recipe").click();
  await until(() => a.find("dialog [role=alert]"));
  assert.match(a.find("dialog").textContent, /Try tomorrow/);
  a.button("Enter manually").click();
  await until(() => a.button("Save recipe"));
  assert.equal(a.scans.length, 1);
});

test("Home replaces stocked pantry suggestions and brings them back when removed from My bar", async (t) => {
  const device = { ...seed, stock: ["Lime"], list: ["Mint", "Lemon"] };
  const a = await openCabinet(t, { device, online: false });
  const suggestions = () =>
    [
      ...a.w.document.querySelectorAll(
        '[aria-labelledby="pantry-heading"] button',
      ),
    ].map((b) => b.textContent);
  const before = suggestions();
  assert.equal(before.length, 8);
  assert.ok(!before.includes("+ Lime"));
  assert.ok(before.includes("+ Orange"));
  a.button("+ Mint").click();
  await until(() => !a.button("+ Mint"));
  assert.deepEqual(suggestions(), [
    ...before.filter((name) => name !== "+ Mint"),
    "+ Soda water",
  ]);
  const saved = JSON.parse(a.w.localStorage.getItem("fox.device.v2"));
  assert.deepEqual(saved.stock, ["Lime", "Mint"]);
  assert.deepEqual(saved.list, ["Lemon"]);
  await a.myBar();
  assert.equal(a.ingredient("Mint").getAttribute("aria-pressed"), "true");
  a.ingredient("Mint").click();
  await until(
    () => a.ingredient("Mint").getAttribute("aria-pressed") === "false",
  );
  a.button("Home").click();
  await until(() => a.button("+ Mint"));
  assert.deepEqual(suggestions(), before);
  assert.equal(a.requests.length, 0);
});

test("a shared bar with one missing pantry item hides the section after the last addition", async (t) => {
  const { default: catalogue } = await import("../src/drinks.json", {
    with: { type: "json" },
  });
  const stock = [
    ...new Set(
      catalogue.flatMap((drink) => drink.items.map((item) => item.name)),
    ),
  ].filter((name) => name !== "Lemon" && name !== "Water");
  const a = await openCabinet(t, {
    signed: true,
    load(shared) {
      shared.cabinet.data.stock = stock;
      return Response.json(shared);
    },
  });
  await until(() => a.find("button.sync"));
  assert.equal(
    a.w.document.querySelectorAll('[aria-labelledby="pantry-heading"] button')
      .length,
    1,
  );
  a.button("+ Lemon").click();
  await until(() => !a.find("#pantry-heading") && a.writes.length === 1);
  assert.equal(a.find('[aria-labelledby="pantry-heading"]'), null);
  assert.ok(a.button("Surprise me"));
  assert.deepEqual(a.writes[0].data.stock, [...stock, "Lemon"]);
  assert.equal(a.w.localStorage.length, 0);
});

test("stock taps serialize against acknowledged revisions and reload with the shared shopping list updated", async (t) => {
  const first = Promise.withResolvers();
  let cabinet = {
    rev: 1,
    data: { stock: [], list: ["Mint", "Lime"], imports: [] },
  };
  const load = (shared) => Response.json({ ...shared, cabinet });
  const a = await openCabinet(t, {
    signed: true,
    device: seed,
    load,
    async save({ scope, rev, data }) {
      assert.equal(scope, "cabinet");
      assert.equal(rev, cabinet.rev);
      if (rev === 1) await first.promise;
      cabinet = { rev: rev + 1, data };
      return Response.json({ rev: cabinet.rev });
    },
  });
  await until(() => a.find("button.sync"));
  await a.myBar();
  a.ingredient("Mint").click();
  await until(() => a.writes.length === 1);
  assert.match(a.find("button.sync").textContent, /Saving stock/);
  a.ingredient("Lime").click();
  await until(
    () => a.ingredient("Lime").getAttribute("aria-pressed") === "true",
  );
  a.ingredient("Mint").click();
  await until(
    () => a.ingredient("Mint").getAttribute("aria-pressed") === "false",
  );
  assert.equal(a.writes.length, 1);
  first.resolve();
  await until(() => a.find("button.sync").textContent.includes("Stock saved"));
  assert.deepEqual(
    a.writes.map(({ rev }) => rev),
    [1, 2],
  );
  assert.deepEqual(cabinet.data, { stock: ["Lime"], list: [], imports: [] });
  assert.equal(a.w.localStorage.fox, JSON.stringify(seed));
  const reloaded = await openCabinet(t, { signed: true, resume: true, load });
  await reloaded.settings();
  assert.deepEqual(reloaded.exported().cabinet, cabinet.data);
  assert.equal(reloaded.button("Save changes").disabled, true);
});

test("failed stock writes stay exportable and wait for review before another save", async (t) => {
  const a = await openCabinet(t, {
    signed: true,
    save: () => Response.json({}, { status: 409 }),
  });
  await until(() => a.find("button.sync"));
  await a.myBar();
  a.ingredient("Mint").click();
  await until(() => a.find(".toast")?.textContent.includes("Stock not saved"));
  a.ingredient("Lime").click();
  await a.settings();
  assert.deepEqual(a.exported().cabinet.stock, ["Mint", "Lime"]);
  assert.match(a.status(), /Newer cabinet/);
  assert.equal(a.button("Save changes").disabled, false);
  assert.equal(a.writes.length, 1);
  assert.equal(a.w.localStorage.length, 0);
});

test("tapping stock cannot publish a pending restore or write to a session-only cabinet", async (t) => {
  for (const sync of [true, false]) {
    const a = await openCabinet(t, { signed: true, sync });
    await a.settings();
    if (sync) {
      const backup = a.exported();
      backup.cabinet.stock = ["Lime"];
      a.restore(backup);
      await until(() => a.exported().cabinet.stock.includes("Lime"));
    } else {
      assert.match(a.find("dialog").textContent, /BAR_SYNC=yes/);
    }
    a.find(".close").click();
    await a.myBar();
    a.ingredient("Mint").click();
    await a.settings();
    assert.ok(a.exported().cabinet.stock.includes("Mint"));
    assert.equal(a.writes.length, 0);
    assert.equal(a.w.localStorage.length, 0);
    assert.equal(!!a.button("Save changes"), sync);
  }
});

test("approved sessions separate guest storage, profile changes, refresh and personal exports", async (t) => {
  let reads = 0;
  const a = await openCabinet(t, {
    signed: true,
    device: seed,
    load(data) {
      if (++reads === 2) data.personal.data.name = "Sam";
      return Response.json(data);
    },
  });
  await a.settings();
  assert.equal(a.name().value, "Alex");
  assert.equal(a.button("Guest"), undefined);
  a.name().focus();
  a.name().blur();
  assert.ok(a.button("Save changes").disabled);
  a.button("Refresh").click();
  await until(() => a.name().value === "Sam");
  a.name().focus();
  a.name().value = "Jamie";
  a.name().blur();
  await until(() => a.exported().personal.name === "Jamie");
  assert.equal(a.exported().people, undefined);
  a.button("Save changes").click();
  await until(() => a.status() === "Changes saved.");
  assert.deepEqual(a.writes, [
    { scope: "personal", rev: 3, data: a.exported().personal },
  ]);
  assert.equal(a.w.localStorage.fox, JSON.stringify(seed));
  assert.equal(a.w.localStorage.length, 1);
  a.restore({ ...a.exported(), owner: "other" });
  await until(() => a.find(".toast")?.textContent === "Invalid backup");
  a.button("Sign out").click();
  await until(() => a.logouts.length === 1 && !a.find("a[download]"));
  assert.equal(a.logouts[0].logoutParams.returnTo, "https://cabinet.test/");
  await a.settings();
  assert.deepEqual(a.exported(), seed);
  assert.equal(a.w.document.body.textContent.includes("Jamie"), false);
});

test("conflicts retain unsaved edits and successful scopes are not replayed", async (t) => {
  const a = await openCabinet(t, {
    signed: true,
    save: ({ scope, rev }) =>
      scope === "personal"
        ? Response.json({}, { status: 409 })
        : Response.json({ rev: rev + 1 }),
  });
  await a.settings();
  const backup = a.exported();
  backup.personal.name = "Recoverable";
  backup.cabinet.stock = ["Mint"];
  a.restore(backup);
  await until(() => a.name().value === "Recoverable");
  a.button("Save changes").click();
  await until(() => a.status()?.includes("Newer personal"));
  assert.deepEqual(a.exported(), backup);
  a.button("Save changes").click();
  await until(() => a.writes.length === 3);
  assert.deepEqual(
    a.writes.map((x) => x.scope),
    ["cabinet", "personal", "personal"],
  );
});

test("failed initial load can retry and sign-out aborts pending reads and ignores late data", async (t) => {
  let reads = 0,
    signal,
    late;
  const pending = Promise.withResolvers();
  const a = await openCabinet(t, {
    signed: true,
    load(data, s) {
      if (++reads === 1) return Response.json({}, { status: 503 });
      signal = s;
      late = data;
      return pending.promise;
    },
  });
  await a.settings();
  a.button("Retry shared cabinet").click();
  await until(() => reads === 2);
  a.button("Sign out").click();
  await until(() => signal.aborted);
  pending.resolve(Response.json(late));
  await a.settings();
  assert.deepEqual(a.exported(), seed);
  assert.ok(a.button("Continue with Google"));
});

test("a blocked shopping list edit preserves the warning and original data", async (t) => {
  const pending = Promise.withResolvers();
  let reads = 0,
    late;
  const a = await openCabinet(t, {
    signed: true,
    load(data) {
      late = data;
      return ++reads === 1 ? Response.json(data) : pending.promise;
    },
  });
  await a.settings();
  a.button("Refresh").click();
  await until(() => reads === 2);
  a.find(".close").click();
  a.button("View recipe").click();
  await until(() => a.button("Add missing to shopping list"));
  a.button("Add missing to shopping list").click();
  await until(() => a.find("dialog .toast"));
  assert.match(a.find("dialog .toast").textContent, /wait/i);
  pending.resolve(Response.json(late));
  a.find(".close").click();
  await a.settings();
  assert.deepEqual(a.exported().cabinet.list, []);
});

test("offline guests retain manual entry and device profiles, restore validation and storage failure recovery", async (t) => {
  const a = await openCabinet(t, { online: false });
  await a.addRecipe();
  assert.equal(a.find("input[capture]"), null);
  a.button("Enter manually").click();
  await until(() => a.button("Save recipe"));
  a.find(".close").click();
  await a.settings();
  a.button("Guest").click();
  await until(() => a.name().value === "Guest");
  Object.defineProperty(a.w, "localStorage", {
    get() {
      throw Error("Storage unavailable");
    },
  });
  const backup = structuredClone(seed);
  backup.people[1].name = "Taylor";
  a.restore(backup);
  await until(() => a.exported().people[1].name === "Taylor");
  assert.equal(a.name().value, "Taylor");
  assert.match(a.find("dialog .toast").textContent, /Storage unavailable/);
  const invalid = structuredClone(backup);
  invalid.people[1].ratings = [];
  a.restore(invalid);
  await until(() => a.find(".toast")?.textContent === "Invalid backup");
  assert.deepEqual(a.exported(), backup);
});

function typeValue(app, selector, value) {
  const field = app.find(selector);
  const setter = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(field),
    "value",
  ).set;
  setter.call(field, value);
  field.dispatchEvent(new app.w.Event("input", { bubbles: true }));
}

async function choosePhoto(app, id) {
  const preview = app.find(".photo-preview");
  preview.click();
  await until(() => app.find(".photo-options"));
  const choices = app.w.document.querySelectorAll(".photo-options button");
  assert.equal(choices.length, 16);
  assert.equal(
    app.find('.photo-options [aria-pressed="true"] img').src,
    preview.querySelector("img").src,
  );
  choices[id].click();
  await until(() => !app.find(".photo-options"));
  assert.equal(
    preview.querySelector("img").getAttribute("src"),
    "/" + id + ".webp",
  );
  assert.equal(app.w.document.activeElement, preview);
}

test("a manual recipe keeps its built-in photo offline after reopening the cabinet", async (t) => {
  const a = await openCabinet(t, { online: false });
  await a.addRecipe();
  a.button("Enter manually").click();
  await until(() => a.button("Save recipe"));
  assert.equal(a.find('dialog input[type="file"]'), null);
  typeValue(a, ".recipe-editor input[maxlength]", "House cooler");
  await choosePhoto(a, 15);
  typeValue(a, '[aria-label="Ingredient 1"]', "Soda");
  typeValue(a, '[aria-label="Amount 1"]', "90");
  const unit = a.find('[aria-label="Unit 1"]');
  unit.value = "ml";
  unit.dispatchEvent(new a.w.Event("change", { bubbles: true }));
  typeValue(a, ".recipe-editor textarea", "Stir.");
  a.button("Save recipe").click();
  await until(() => a.button("Edit recipe"));
  assert.equal(a.requests.length, 0);
  const device = JSON.parse(a.w.localStorage.getItem("fox.device.v2"));
  assert.equal(device.imports[0].photoId, 15);
  const reopened = await openCabinet(t, { device, online: false });
  reopened.button("Explore").click();
  await until(() => reopened.button("My recipes"));
  reopened.button("My recipes").click();
  await until(
    () => reopened.find(".tile strong")?.textContent === "House cooler",
  );
  assert.equal(reopened.find(".tile img").getAttribute("src"), "/15.webp");
  assert.equal(reopened.requests.length, 0);
});

test("offline editing, copying and restoring preserve the favourite, notes and independent version", async (t) => {
  const device = structuredClone(seed);
  device.people[0].fav = ["drink-001"];
  device.people[0].notes = { "drink-001": "More ice" };
  const a = await openCabinet(t, { device, online: false });
  a.button("View recipe").click();
  await until(() => a.button("Edit recipe"));
  a.find('[aria-label="More servings"]').click();
  a.button("Edit recipe").click();
  await until(() => a.button("Cancel"));
  assert.equal(a.find('[aria-label="Amount 1"]').value, "45");
  await choosePhoto(a, 11);
  typeValue(a, '[aria-label="Amount 1"]', "60");
  typeValue(a, ".recipe-editor input[maxlength]", "House pour");
  typeValue(a, ".recipe-editor textarea", "Stir over ice.");
  a.button("Save changes").click();
  await until(() => a.button("Restore original"));
  assert.equal(a.find(".banner h2").textContent, "House pour");
  assert.equal(a.find(".ingredient b").textContent, "60 ml");
  assert.equal(a.find("li").textContent, "Stir over ice.");
  assert.equal(a.find("textarea").value, "More ice");
  a.button("Create my version").click();
  await until(() => a.button("Save my version"));
  assert.equal(a.find(".photo-preview img").getAttribute("src"), "/11.webp");
  await choosePhoto(a, 5);
  typeValue(a, ".recipe-editor input[maxlength]", "old fashioned");
  a.button("Save my version").click();
  await until(() => a.find(".alert"));
  typeValue(a, ".recipe-editor input[maxlength]", "A variation");
  a.button("Save my version").click();
  await until(() => a.button("Delete recipe"));
  assert.equal(a.find("textarea").value, "");
  a.find(".close").click();
  await until(
    () => a.button("My recipes")?.getAttribute("aria-pressed") === "true",
  );
  const tiles = () =>
    [...a.w.document.querySelectorAll(".tile strong")].map(
      (x) => x.textContent,
    );
  assert.deepEqual(tiles(), ["House pour", "A variation"]);
  assert.deepEqual(
    [...a.w.document.querySelectorAll(".tile img")].map((img) =>
      img.getAttribute("src"),
    ),
    ["/11.webp", "/5.webp"],
  );
  a.find(".tile").click();
  await until(() => a.button("Restore original"));
  a.button("Restore original").click();
  await until(() => a.find(".banner h2").textContent === "Old Fashioned");
  assert.equal(a.find(".ingredient b").textContent, "45 ml");
  assert.equal(a.find("textarea").value, "More ice");
  assert.ok(a.find(".banner .liked"));
  a.find(".close").click();
  await until(() => !a.find(".banner"));
  assert.deepEqual(tiles(), ["A variation"]);
  a.find(".tile").click();
  await until(() => a.button("Edit recipe"));
  assert.equal(a.find(".ingredient b").textContent, "60 ml");
  a.button("Edit recipe").click();
  await until(() => a.button("Cancel"));
  await choosePhoto(a, 7);
  typeValue(a, '[aria-label="Amount 1"]', "20");
  a.button("Cancel").click();
  await until(() => a.button("Edit recipe"));
  assert.equal(a.find(".ingredient b").textContent, "60 ml");
  a.button("Edit recipe").click();
  await until(() => a.button("Cancel"));
  assert.equal(a.find(".photo-preview img").getAttribute("src"), "/5.webp");
  typeValue(a, '[aria-label="Amount 1"]', "30");
  a.button("Save changes").click();
  await until(() => a.button("Delete recipe"));
  const saved = JSON.parse(a.w.localStorage.getItem("fox.device.v2"));
  assert.equal(saved.imports.length, 1);
  assert.equal(saved.imports[0].items[0].q, 30);
  assert.equal(saved.imports[0].photoId, 5);
  assert.deepEqual(saved.overrides, []);
  assert.equal(a.requests.length, 0);
});

test("hiding affects just this profile, including highlights, favourites, and shopping suggestions", async (t) => {
  const device = structuredClone(seed);
  device.people[0].fav = ["drink-001"];
  const a = await openCabinet(t, { device });
  a.button("View recipe").click();
  await until(() => a.button("Hide recipe"));
  a.button("Hide recipe").click();
  await until(() => a.find("h1").textContent !== "Old Fashioned");
  a.button("Shopping").click();
  await until(() => a.find("main h2"));
  const suggestions = [
    ...a.w.document.querySelectorAll("main .line small"),
  ].flatMap((el) => el.textContent.split(", "));
  assert.ok(!suggestions.includes("Old Fashioned"));
  a.button("Favourites").click();
  await until(() => a.find("main h2")?.textContent.startsWith("Favourites"));
  assert.equal(a.find(".tile"), null);
  await a.settings();
  assert.deepEqual(a.exported().people[0].hidden, ["drink-001"]);
  assert.equal(a.exported().people[1].hidden, undefined);
  a.button("Guest").click();
  await until(() => a.name().value === "Guest");
  a.find(".close").click();
  a.button("Home").click();
  await until(() => a.find("h1")?.textContent === "Old Fashioned");
  await a.settings();
  a.button("Host").click();
  await until(() => a.name().value === "Host");
  a.find(".close").click();
  a.button("Explore").click();
  await until(() => a.button("Hidden"));
  a.button("Hidden").click();
  await until(() => a.button("Show recipe"));
  assert.equal(a.find(".tile strong").textContent, "Old Fashioned");
  a.button("Show recipe").click();
  await until(() => !a.button("Hidden"));
  a.button("Favourites").click();
  await until(() => a.w.document.querySelectorAll(".tile").length === 1);
  assert.equal(a.find(".tile strong").textContent, "Old Fashioned");
});

test("a fully hidden menu has a recovery path and restoring an old backup clears newer edits", async (t) => {
  const { default: catalogue } = await import("../src/drinks.json", {
    with: { type: "json" },
  });
  const device = structuredClone(seed);
  device.people[0].hidden = catalogue.map((d) => d.id);
  device.overrides = [
    {
      id: "drink-001",
      name: "New recipe",
      finish: "Mint",
      items: catalogue[0].items,
      steps: ["Stir."],
    },
  ];
  const a = await openCabinet(t, { device });
  a.button("View hidden recipes").click();
  await until(() => a.find(".unhide"));
  assert.equal(a.find(".tile strong").textContent, "New recipe");
  await a.settings();
  a.restore(seed);
  await until(() => a.exported().overrides === undefined);
  assert.deepEqual(a.exported(), seed);
  a.find(".close").click();
  a.button("Home").click();
  await until(() => a.find("h1")?.textContent === "Old Fashioned");
});

test("member recipe changes and hidden IDs save under separate revisions without a scan", async (t) => {
  const a = await openCabinet(t, { signed: true });
  await until(() => a.find("button.sync"));
  a.button("View recipe").click();
  await until(() => a.button("Edit recipe"));
  a.button("Edit recipe").click();
  await until(() => a.button("Cancel"));
  typeValue(a, '[aria-label="Amount 1"]', "65");
  a.button("Save changes").click();
  await until(() => a.button("Hide recipe"));
  a.button("Hide recipe").click();
  await until(() => !a.find(".banner"));
  await a.settings();
  assert.deepEqual(a.exported().personal.hidden, ["drink-001"]);
  a.button("Save changes").click();
  await until(() => a.status() === "Changes saved.");
  assert.deepEqual(
    a.writes.map((x) => [x.scope, x.rev]),
    [
      ["cabinet", 1],
      ["personal", 3],
    ],
  );
  assert.equal(a.writes[0].data.overrides[0].items[0].q, 65);
  assert.equal(a.writes[0].data.hidden, undefined);
  assert.equal(a.writes[1].data.overrides, undefined);
  assert.equal(a.scans.length, 0);
  assert.equal(a.w.localStorage.length, 0);
});
