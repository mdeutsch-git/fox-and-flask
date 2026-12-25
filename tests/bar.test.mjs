import test from "node:test";
import assert from "node:assert/strict";
import { getDatabase } from "@netlify/database";
import handle from "../netlify/functions/bar.ts";
import { seed } from "../src/model.ts";

test("the cabinet handler distinguishes client errors, stale saves and outages", async (t) => {
  // Exercise the real handler, origin check and SQL adapter with a disposable row.
  const origin = "https://cabinet.test";
  const identity = { user: { email: "member@example.test" } };
  const previousEnv = process.env;
  process.env = {
    ...previousEnv,
    BAR_EMAILS: identity.user.email,
    NETLIFY_DB_URL: "postgres://fixture.invalid/test",
    NETLIFY_DB_DRIVER: "server",
  };
  t.after(() => {
    process.env = previousEnv;
  });
  globalThis.netlifyIdentityContext = identity;
  t.after(() => {
    delete globalThis.netlifyIdentityContext;
  });
  let row = { data: null, rev: 0 };
  let queries = 0;
  let unavailable = false;
  const pool = getDatabase().pool;
  t.after(() => pool.end());
  t.mock.method(
    Object.getPrototypeOf(pool),
    "query",
    async ({ text }, params) => {
      queries++;
      if (unavailable) throw Error("Database unavailable");
      if (text.startsWith("SELECT")) return { rows: [row] };
      if (text.startsWith("UPDATE") && params[1] === row.rev) {
        row = { data: JSON.parse(params[0]), rev: row.rev + 1 };
        return { rows: [{ rev: row.rev }] };
      }
      return { rows: [] };
    },
  );
  const request = (method, body, headers = { origin }) =>
    handle(
      new Request(origin + "/.netlify/functions/bar", {
        method,
        headers,
        body,
      }),
    );
  const save = JSON.stringify({ data: seed, rev: 0 });
  for (const headers of [{}, { origin: "https://elsewhere.test" }]) {
    assert.equal((await request("PUT", save, headers)).status, 403);
  }
  for (const body of [
    "{",
    "null",
    "[]",
    "42",
    "{}",
    JSON.stringify({ data: seed, rev: "0" }),
  ]) {
    assert.equal((await request("PUT", body)).status, 400);
  }
  const invalid = structuredClone(seed);
  invalid.people[0].notes = true;
  assert.equal(
    (await request("PUT", JSON.stringify({ data: invalid, rev: 0 }))).status,
    400,
  );
  assert.equal((await request("PUT", " ".repeat(250001))).status, 413);
  assert.equal(queries, 0);
  assert.deepEqual(await (await request("GET")).json(), { data: null, rev: 0 });
  assert.equal((await request("PUT", save)).status, 200);
  assert.equal((await request("PUT", save)).status, 409);
  assert.deepEqual(await (await request("GET")).json(), { data: seed, rev: 1 });
  unavailable = true;
  assert.equal((await request("GET")).status, 503);
  delete globalThis.netlifyIdentityContext;
  assert.equal((await request("GET")).status, 403);
});
