import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getDatabase } from "@netlify/database";
import { PGlite } from "@electric-sql/pglite";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import bar from "../netlify/functions/bar.ts";
import scan from "../netlify/functions/scan.ts";
import { profile, seed } from "../src/model.ts";
import { parseDraft, recipe } from "../src/import.ts";
import { migrate, preview } from "../scripts/migrate.mjs";
import { onExecutePostLogin } from "../auth0/post-login.cjs";

const origin = "https://cabinet.test",
  issuer = "https://tenant.test/",
  audience = origin + "/api",
  clientId = "spa",
  ns = origin + "/claims";
const env = {
  AUTH0_ISSUER: issuer,
  AUTH0_AUDIENCE: audience,
  AUTH0_CLIENT_ID: clientId,
  AUTH0_CLAIM_NAMESPACE: ns,
  BAR_EMAILS: " FIRST@example.test, second@example.test ",
  BAR_SYNC: "yes",
  NETLIFY_DB_URL: "postgres://fixture.invalid/test",
  NETLIFY_DB_DRIVER: "server",
  SCAN_DAILY_LIMIT: "2",
  TETRATE_API_KEY: "fixture",
  TETRATE_MODEL: "fixture",
};
const input = {
  name: "Two sours",
  servings: 2,
  items: [
    ["Bourbon", 90],
    ["Lemon", 40],
    ["Simple syrup", 30],
  ].map(([name, q]) => ({ name, q, unit: "ml" })),
  steps: ["Shake."],
};
const photo =
  "data:image/jpeg;base64," +
  Buffer.from([255, 216, 255, 224, 255, 217]).toString("base64");
const db = new PGlite();
const initialMigration = await readFile(
  "netlify/database/migrations/0001_fox_household.sql",
  "utf8",
);
const key = await generateKeyPair("RS256");
async function googleClaims(overrides = {}) {
  const claims = {};
  await onExecutePostLogin(
    {
      secrets: env,
      client: { client_id: clientId },
      resource_server: { identifier: audience },
      connection: { strategy: "google-oauth2" },
      user: { email: " First@Example.test ", email_verified: true },
      ...overrides,
    },
    { accessToken: { setCustomClaim: (k, v) => (claims[k] = v) } },
  );
  return claims;
}
const google = await googleClaims();
async function token(claims = {}, signer = key.privateKey) {
  return new SignJWT({
    iss: issuer,
    sub: "google-oauth2|one",
    aud: [audience, issuer + "userinfo"],
    azp: clientId,
    exp: Math.floor(Date.now() / 1000) + 300,
    ...google,
    ...claims,
  })
    .setProtectedHeader({ kid: "test", alg: "RS256" })
    .sign(signer);
}
const first = await token(),
  second = await token({
    sub: "google-oauth2|two",
    [ns + "/email"]: "second@example.test",
  });
let calls, queries, unavailable, timeout;
before(async (t) => {
  process.env = { ...process.env, ...env };
  await db.exec(initialMigration);
  const pool = getDatabase().pool;
  t.mock.method(
    Object.getPrototypeOf(pool),
    "query",
    async ({ text }, params) => {
      queries++;
      if (unavailable && text.includes(unavailable))
        throw Error("Database unavailable");
      return db.query(text, params);
    },
  );
  const jwk = await exportJWK(key.publicKey);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url) === "https://outage.test/.well-known/jwks.json")
      return new Response("upstream details", { status: 502 });
    if (String(url) === issuer + ".well-known/jwks.json")
      return Response.json({ keys: [{ ...jwk, kid: "test", alg: "RS256" }] });
    calls++;
    assert.equal(url, "https://api.router.tetrate.ai/v1/chat/completions");
    if (timeout) throw Error("timeout");
    assert.equal(
      JSON.parse(options.body).messages[1].content[1].image_url.url,
      photo,
    );
    return Response.json({
      choices: [{ message: { content: JSON.stringify(input) } }],
    });
  });
});
after(() => db.close());
beforeEach(async () => {
  Object.assign(process.env, env);
  calls = queries = 0;
  unavailable = timeout = false;
  await db.exec(
    "TRUNCATE fox_members, fox_cabinet, fox_legacy_import CASCADE; INSERT INTO fox_cabinet(id) VALUES(1)",
  );
});
function request(
  handler,
  bearer,
  method,
  body,
  headers = { origin },
  suffix = "",
) {
  return handler(
    new Request(origin + "/.netlify/functions/" + handler.name + suffix, {
      method,
      body,
      headers: {
        ...headers,
        ...(bearer ? { authorization: "Bearer " + bearer } : {}),
      },
    }),
  );
}
const read = async (t) => (await request(bar, t, "GET")).json();
const member = async (t) =>
  (await request(bar, t, "GET", undefined, {}, "?membership")).json();
const put = (t, scope, data, rev = 0) =>
  request(bar, t, "PUT", JSON.stringify({ scope, data, rev }));
const upload = (t, data = photo) => request(scan, t, "POST", data);

test("the initial Netlify migration matches the manual schema and preserves an existing cabinet", async () => {
  const manual = await readFile("db/schema.sql", "utf8");
  const sql = (text) => text.replace(/^--.*$/gm, "").trim();
  assert.equal(sql(manual), `BEGIN;\n${sql(initialMigration)}\nCOMMIT;`);

  await db.exec(`UPDATE fox_cabinet SET rev = 7,
    data = '{"stock":["Lime"],"list":[],"imports":[]}' WHERE id = 1`);
  await db.transaction((tx) => tx.exec(initialMigration));
  const { rows } = await db.query("SELECT id, rev, data FROM fox_cabinet");
  assert.deepEqual(rows, [
    { id: 1, rev: 7, data: { stock: ["Lime"], list: [], imports: [] } },
  ]);
});

test("the Action issues claims only for verified Google users on the household SPA and API", async () => {
  assert.deepEqual(google, {
    [ns + "/provider"]: "google-oauth2",
    [ns + "/email"]: " First@Example.test ",
    [ns + "/email_verified"]: true,
  });
  assert.deepEqual(
    await googleClaims({ transaction: { protocol: "oauth2-refresh-token" } }),
    google,
  );
  for (const event of [
    { client: { client_id: "other" } },
    { resource_server: { identifier: "another-api" } },
    { secrets: {} },
    { secrets: undefined },
    { connection: { strategy: "email" } },
    { connection: { strategy: "auth0" } },
    { connection: undefined },
    { user: { email: "first@example.test", email_verified: false } },
    { user: { email_verified: true } },
  ])
    assert.deepEqual(await googleClaims(event), {});
});

test("both endpoints require signed, unexpired API access tokens from the configured SPA", async () => {
  for (const bad of [
    null,
    "invalid",
    await token({}, (await generateKeyPair("RS256")).privateKey),
    await token({ exp: 1 }),
    await token({ exp: undefined }),
    await token({ sub: "" }),
    await token({ iss: origin }),
    await token({ aud: clientId }),
    await token({ aud: "other-api" }),
    await token({ azp: "other-client" }),
  ]) {
    for (const response of [
      await request(bar, bad, "GET"),
      await upload(bad),
    ]) {
      assert.equal(response.status, 401);
      assert.match(response.headers.get("Cache-Control"), /no-store/);
    }
  }
  assert.equal(queries, 0);
  assert.equal(calls, 0);
});

test("an omitted slash in the issuer setting still requires the exact Auth0 issuer in signed tokens", async () => {
  process.env.AUTH0_ISSUER = " https://tenant.test ";
  const { id } = await member(first);
  assert.ok(id);
  const wrong = await token({ iss: "https://tenant.test" });
  assert.equal((await request(bar, wrong, "GET")).status, 401);
  process.env.AUTH0_ISSUER = issuer;
  assert.equal((await member(first)).id, id);
});

test("configuration and signing key failures stop before membership and expose no values", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const check = async (code) => {
    const r = await request(bar, first, "GET", undefined, {}, "?membership");
    assert.equal(r.status, 503);
    assert.match(r.headers.get("cache-control"), /no-store/);
    assert.deepEqual(await r.json(), {
      error: "Household service unavailable. Try again later.",
      code,
    });
  };
  Object.assign(process.env, {
    AUTH0_ISSUER: "https://tenant.test/unexpected",
    AUTH0_AUDIENCE: clientId,
    AUTH0_CLAIM_NAMESPACE: ns + "/",
    BAR_EMAILS: " , ",
  });
  await check("auth_config");
  assert.deepEqual(log.mock.calls[0].arguments, [
    "Check household settings in Netlify",
    "AUTH0_ISSUER, AUTH0_AUDIENCE, AUTH0_CLAIM_NAMESPACE, BAR_EMAILS",
  ]);
  Object.assign(process.env, env);
  delete process.env.AUTH0_CLIENT_ID;
  await check("auth_config");
  assert.equal(log.mock.calls[1].arguments[1], "AUTH0_CLIENT_ID");
  Object.assign(process.env, env, { AUTH0_ISSUER: "https://outage.test/" });
  await check("signing_keys");
  assert.equal(log.mock.callCount(), 2);
  assert.equal(queries, 0);
  assert.equal(calls, 0);
});

test("membership distinguishes a disconnected database, a missing table and a failed query", async () => {
  // A fresh function instance has no cached pool.
  const { membership } = await import("../netlify/lib/auth.ts?cold-start");
  delete process.env.NETLIFY_DB_URL;
  const missing = await membership({
    issuer,
    subject: "one",
    email: "first@example.test",
  });
  assert.equal(missing.status, 503);
  assert.equal((await missing.json()).code, "database_config");
  process.env.NETLIFY_DB_URL = env.NETLIFY_DB_URL;
  await db.exec("ALTER TABLE fox_personal RENAME TO fixture_personal");
  try {
    const r = await request(bar, first, "GET", undefined, {}, "?membership");
    assert.equal(r.status, 503);
    assert.deepEqual(await r.json(), {
      error: "Household service unavailable. Try again later.",
      code: "database_schema",
    });
  } finally {
    await db.exec("ALTER TABLE fixture_personal RENAME TO fox_personal");
  }
  unavailable = "fox_members";
  assert.deepEqual(await member(first), {
    error: "Household service unavailable. Try again later.",
    code: "database_unavailable",
  });
  unavailable = false;
  assert.ok((await member(first)).id);
  assert.equal(calls, 0);
});

test("membership separates missing Google claims from an unapproved address without exposing account details", async () => {
  for (const [bearer, headers, expected] of [
    [first, { origin: "https://other.test" }, "site_origin"],
    [await token({ [ns + "/provider"]: undefined }), {}, "google_claims"],
    [await token({ [ns + "/email_verified"]: false }), {}, "google_claims"],
    [await token({ [ns + "/email"]: undefined }), {}, "google_claims"],
    [
      await token({ [ns + "/email"]: "outside@example.test" }),
      {},
      "email_not_approved",
    ],
  ]) {
    const response = await request(
      bar,
      bearer,
      "GET",
      undefined,
      headers,
      "?membership",
    );
    assert.equal(response.status, 403);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const body = await response.json();
    assert.equal(body.code, expected);
    assert.doesNotMatch(JSON.stringify(body), /@|google-oauth2|Bearer/);
  }
  assert.equal(queries, 0);
  assert.equal(calls, 0);
});

test("old email tokens cannot open a cabinet or scan, and Google cannot inherit an email membership", async () => {
  for (const bad of [
    await token({ sub: "email|one", [ns + "/provider"]: undefined }),
    await token({ [ns + "/provider"]: "email" }),
    await token({ [ns + "/provider"]: undefined }),
  ]) {
    assert.equal((await request(bar, bad, "GET")).status, 403);
    assert.equal((await upload(bad)).status, 403);
  }
  assert.equal(queries, 0);
  await db.query(
    "INSERT INTO fox_members (issuer,subject,email) VALUES ($1,$2,$3)",
    [issuer, "email|existing", "first@example.test"],
  );
  assert.equal((await request(bar, first, "GET")).status, 403);
  assert.equal((await member(first)).code, "binding_changed");
  assert.equal((await upload(first)).status, 403);
  assert.deepEqual((await db.query("SELECT subject FROM fox_members")).rows, [
    { subject: "email|existing" },
  ]);
  assert.equal(calls, 0);
});

test("unverified or revoked users, wrong origins and changed bindings cannot access data or pay for scans", async () => {
  for (const bad of [
    await token({ [ns + "/email_verified"]: "true" }),
    await token({ [ns + "/email_verified"]: false }),
    await token({ [ns + "/email"]: "outside@example.test" }),
    await token({ [ns + "/email"]: undefined }),
  ]) {
    assert.equal((await request(bar, bad, "GET")).status, 403);
    assert.equal((await upload(bad)).status, 403);
  }
  for (const headers of [{}, { origin: "https://elsewhere.test" }]) {
    assert.equal((await request(bar, first, "PUT", "{}", headers)).status, 403);
    assert.equal(
      (await request(scan, first, "POST", photo, headers)).status,
      403,
    );
  }
  assert.equal(queries, 0);
  assert.equal((await member(first)).email, "first@example.test");
  for (const collision of [
    await token({ sub: "google-oauth2|another" }),
    await token({ [ns + "/email"]: "second@example.test" }),
  ]) {
    assert.equal((await request(bar, collision, "GET")).status, 403);
    assert.equal((await upload(collision)).status, 403);
  }
  process.env.BAR_EMAILS = "second@example.test";
  assert.equal((await request(bar, first, "GET")).status, 403);
  assert.equal((await upload(first)).status, 403);
  assert.equal(calls, 0);
});

test("malformed, oversized and forged ownership updates fail before querying PostgreSQL", async () => {
  const record = { scope: "personal", rev: 0, data: profile("Alex") };
  for (const value of [
    "{",
    "null",
    "[]",
    "42",
    "{}",
    JSON.stringify({ data: seed, rev: 0 }),
    JSON.stringify({ ...record, rev: "0" }),
    JSON.stringify({ ...record, owner: "other" }),
    JSON.stringify({ ...record, data: { ...record.data, ratings: [] } }),
    JSON.stringify({ ...record, data: { ...record.data, member_id: "other" } }),
    JSON.stringify({ ...record, scope: "cabinet", data: seed }),
  ]) {
    assert.equal((await request(bar, first, "PUT", value)).status, 400);
  }
  assert.equal(
    (await request(bar, first, "PUT", "é".repeat(125001))).status,
    413,
  );
  assert.equal(queries, 0);
  unavailable = "fox_members";
  assert.equal((await request(bar, first, "GET")).status, 503);
  assert.equal((await upload(first)).status, 503);
  assert.equal(calls, 0);
});

test("two members share reviewed imports but read and update only their own records with independent revisions", async () => {
  const empty = await read(first);
  assert.deepEqual(empty.cabinet, {
    rev: 0,
    data: { stock: [], list: [], imports: [] },
  });
  const draft = await (await upload(first)).json();
  const drink = recipe(draft, []);
  assert.deepEqual(
    drink.items.map((i) => i.q),
    [45, 20, 15],
  );
  const cabinet = { stock: ["Bourbon"], list: ["Lemon"], imports: [drink] };
  const personal = {
    ...profile("Alex"),
    fav: [drink.id],
    ratings: { [drink.id]: 5 },
    notes: { [drink.id]: "personal" },
    history: [drink.id],
  };
  const results = await Promise.all([
    put(first, "cabinet", cabinet),
    put(second, "cabinet", cabinet),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await put(first, "personal", personal)).status, 200);
  assert.equal((await put(first, "personal", profile("Other"))).status, 409);
  assert.deepEqual(await read(second), {
    cabinet: { data: cabinet, rev: 1 },
    personal: { data: profile("Member"), rev: 0 },
  });
  assert.equal((await put(second, "personal", profile("Sam"))).status, 200);
  assert.deepEqual((await read(first)).personal, { data: personal, rev: 1 });
  assert.equal(
    (
      await put(
        second,
        "cabinet",
        { ...cabinet, imports: [{ ...drink, people: [] }] },
        1,
      )
    ).status,
    400,
  );
});

test("a serialized empty membership flag works with sync off and still requires approval", async () => {
  delete process.env.BAR_SYNC;
  const check = (bearer) =>
    request(bar, bearer, "GET", undefined, {}, "?membership=");
  assert.equal((await check(null)).status, 401);
  assert.equal(
    (await check(await token({ [ns + "/provider"]: undefined }))).status,
    403,
  );
  assert.equal(queries, 0);
  const expected = await member(first);
  assert.equal(expected.sync, false);
  assert.deepEqual(await (await check(first)).json(), expected);
  assert.equal((await request(bar, first, "GET")).status, 403);
});

test("concurrent scan reservations enforce a per-member UTC cap with sync disabled", async () => {
  process.env.BAR_SYNC = "no";
  assert.equal((await member(first)).sync, false);
  assert.equal((await request(bar, first, "GET")).status, 403);
  assert.equal((await put(first, "personal", profile("Alex"))).status, 403);
  const responses = await Promise.all(
    Array.from({ length: 8 }, () => upload(first)),
  );
  assert.equal(responses.filter((r) => r.status === 200).length, 2);
  assert.equal(
    responses.filter(
      (r) => r.status === 429 && Number(r.headers.get("retry-after")) > 0,
    ).length,
    6,
  );
  assert.equal(calls, 2);
  assert.deepEqual(await (await upload(second)).json(), parseDraft(input));
  assert.equal(calls, 3);
  await db.exec("UPDATE fox_scan_usage SET day=day-1");
  assert.equal((await upload(first)).status, 200);
});

test("invalid images, disabled limits and accounting outages never reach the router, timeouts are not replayed", async () => {
  for (const body of ["wrong", "data:image/jpeg;base64,/9j/AA=="])
    assert.equal((await upload(first, body)).status, 400);
  assert.equal((await upload(first, " ".repeat(2900001))).status, 413);
  assert.equal(
    (
      await request(scan, first, "POST", photo, {
        origin,
        "Content-Length": "2900001",
      })
    ).status,
    413,
  );
  for (const value of ["0", "2.5", "", "abc"]) {
    process.env.SCAN_DAILY_LIMIT = value;
    assert.equal((await upload(first)).status, 503);
  }
  process.env.SCAN_DAILY_LIMIT = "1";
  unavailable = "fox_scan_usage";
  assert.equal((await upload(first)).status, 503);
  assert.equal(calls, 0);
  unavailable = false;
  timeout = true;
  assert.equal((await upload(first)).status, 502);
  assert.equal((await upload(first)).status, 429);
  assert.equal(calls, 1);
});

test("explicit legacy mapping, dry run, rollback, idempotency and restore preserve counts and ownership", async () => {
  const one = await member(first),
    two = await member(second);
  const { id, ...legacy } = recipe(parseDraft(input), []);
  const backup = {
    stock: ["Gin"],
    list: ["Mint"],
    imports: [legacy],
    people: [
      {
        ...profile("Host"),
        notes: { "Two sours": "private" },
        fav: ["Old Fashioned"],
      },
      {
        ...profile("Guest"),
        history: ["Two sours"],
        ratings: { "Old Fashioned": 4 },
      },
    ],
  };
  assert.equal(preview(backup).profiles[0].notes, 1);
  await assert.rejects(migrate(db, backup, [one.id, one.id]));
  await assert.rejects(migrate(db, backup, [one.id, crypto.randomUUID()]));
  assert.equal((await read(first)).personal.rev, 0);
  assert.equal(await migrate(db, backup, [two.id, one.id]), "Imported");
  const restored = await read(first),
    other = await read(second);
  assert.deepEqual(restored.personal.data.history, [
    restored.cabinet.data.imports[0].id,
  ]);
  assert.deepEqual(restored.personal.data.ratings, { "drink-001": 4 });
  assert.deepEqual(restored.personal.data.notes, {});
  assert.deepEqual(other.personal.data.fav, ["drink-001"]);
  assert.equal(
    other.personal.data.notes[other.cabinet.data.imports[0].id],
    "private",
  );
  assert.equal(await migrate(db, backup, [two.id, one.id]), "Already imported");
  await assert.rejects(migrate(db, backup, [one.id, two.id]));
  assert.deepEqual(await read(first), restored);
});

test("recipe edits use the shared revision while hidden IDs stay private to each member", async () => {
  const { cabinet, personal } = await read(first);
  const change = {
    id: "drink-001",
    name: "Old Fashioned",
    photoId: 15,
    items: [{ name: "Bourbon", unit: "ml", q: 50 }],
    steps: ["Stir."],
    finish: "Orange",
  };
  const shared = { ...cabinet.data, overrides: [change] };
  const prefs = { ...personal.data, hidden: [change.id] };
  assert.equal((await put(first, "cabinet", shared)).status, 200);
  assert.equal((await put(second, "cabinet", cabinet.data)).status, 409);
  assert.equal((await put(first, "personal", prefs)).status, 200);
  assert.deepEqual((await read(first)).personal.data, prefs);
  const other = await read(second);
  assert.deepEqual(other.cabinet.data, shared);
  assert.equal(other.personal.data.hidden, undefined);
  const invalid = { ...shared, overrides: [{ ...change, photoId: 16 }] };
  assert.equal((await put(second, "cabinet", invalid, 1)).status, 400);
  assert.equal(
    (await put(second, "cabinet", { ...shared, hidden: [change.id] }, 1))
      .status,
    400,
  );
  assert.equal(
    (
      await put(
        second,
        "cabinet",
        { ...shared, overrides: [{ ...change, owner: "one" }] },
        1,
      )
    ).status,
    400,
  );
  assert.equal(
    (await put(second, "cabinet", { ...shared, overrides: [] }, 1)).status,
    200,
  );
  assert.deepEqual((await read(first)).cabinet.data.overrides, []);
  assert.deepEqual((await read(first)).personal.data.hidden, [change.id]);
});
