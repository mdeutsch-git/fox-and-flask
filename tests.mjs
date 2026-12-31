import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import drinks from "./src/drinks.json" with { type: "json" };
import { valid, seed, missing, amount } from "./src/model.ts";
import { directions } from "./src/methods.ts";
test("catalogue", () => {
  assert.equal(new Set(drinks.map((d) => d.name)).size, 91);
  for (const d of drinks) {
    assert.ok(existsSync("public/" + d.pic + ".webp"));
    assert.ok(directions(d)?.length >= 2);
    assert.ok(d.items.every((i) => i.q > 0 && i.name));
    assert.deepEqual(
      missing(
        d,
        d.items.map((i) => i.name),
      ),
      [],
    );
  }
});
test("matches only available bottles", () => {
  assert.deepEqual(
    drinks.filter((d) => !missing(d, seed.stock).length).map((d) => d.name),
    ["Manhattan", "Mezcal Old Fashioned", "Bourbon & Bloom"],
  );
  assert.deepEqual(missing(drinks[0], seed.stock), ["Sugar"]);
  assert.deepEqual(missing(drinks[6], ["Cointreau", "Lime", "Mezcal"]), [
    "Tequila",
  ]);
});
test("quantities", () => {
  assert.equal(amount(drinks[0].items[0], 2, false), "90 ml");
  assert.equal(amount(drinks[0].items[0], 2, true), "3.04 oz");
  assert.equal(amount(drinks[0].items[2], 2, true), "6 dashes");
});
test("Mezcal Margarita uses one teaspoon of agave per serving in both unit views", () => {
  const { items } = drinks.find((drink) => drink.id === "drink-002");
  const measures = (servings, oz) =>
    Object.fromEntries(items.map((i) => [i.name, amount(i, servings, oz)]));
  assert.deepEqual(measures(1, true), {
    Mezcal: "1.5 oz",
    Lime: "0.75 oz",
    Agave: "1 tsp",
    Cointreau: "0.75 oz",
  });
  assert.deepEqual(measures(2, false), {
    Mezcal: "88.72 ml",
    Lime: "44.36 ml",
    Agave: "2 tsp",
    Cointreau: "44.36 ml",
  });
});
test("restore validation", () => {
  assert.ok(valid(seed));
  assert.ok(!valid({ people: [] }));
  assert.ok(!valid({ ...seed, stock: [2] }));
});
test("notes and ratings must be dictionaries with valid entries", () => {
  const withProfile = (patch) => ({
    ...seed,
    people: [{ ...seed.people[0], ...patch }, seed.people[1]],
  });
  assert.ok(
    valid(
      withProfile({
        notes: { Manhattan: "More ice" },
        ratings: { Manhattan: 5, Negroni: 1 },
      }),
    ),
  );
  for (const field of ["notes", "ratings"]) {
    for (const value of [null, [], ["a"], false, true, 1, "abc"]) {
      assert.equal(
        valid(withProfile({ [field]: value })),
        false,
        field + " = " + JSON.stringify(value),
      );
    }
  }
  assert.equal(valid(withProfile({ notes: { Manhattan: 3 } })), false);
  for (const value of [0, 6, 1.5, "3"]) {
    assert.equal(valid(withProfile({ ratings: { Manhattan: value } })), false);
  }
});
import { recipe, parseDraft } from "./src/import.ts";
import { extract } from "./netlify/functions/scan.ts";
const sample = {
  name: "Test sour",
  servings: 2,
  items: [{ q: 3, unit: "oz", name: "bourbon" }],
  steps: ["Shake."],
};
test("review and scale a two-serving import", () => {
  const item = recipe(parseDraft(sample), drinks);
  assert.equal(amount(item.items[0], 2, true), "3 oz");
  assert.deepEqual(missing(item, seed.stock), []);
  assert.ok(valid({ ...seed, imports: [item] }));
  assert.throws(() => recipe({ ...sample, servings: null }, drinks));
  assert.throws(() =>
    recipe(
      { ...sample, items: [{ q: null, name: "Gin", unit: "ml" }] },
      drinks,
    ),
  );
  assert.throws(() => recipe({ ...sample, name: "manhattan" }, drinks));
});
test("router request and invalid output handling", async () => {
  const photo = "data:image/jpeg;base64,/9j/AA==";
  const fake = async (url, opts) => {
    assert.equal(url, "https://api.router.tetrate.ai/v1/chat/completions");
    const data = JSON.parse(opts.body);
    assert.equal(data.messages[1].content[1].image_url.url, photo);
    assert.equal(opts.headers.Authorization, "Bearer test");
    return Response.json({
      choices: [{ message: { content: JSON.stringify(sample) } }],
    });
  };
  assert.deepEqual(
    await (await extract(photo, "test", "test-model", fake)).json(),
    parseDraft(sample),
  );
  assert.equal(
    (await extract(photo, "test", "test-model", async () => Response.json({})))
      .status,
    422,
  );
});

test("imported drafts reject unusable structure and leave uncertain amounts and units for review", () => {
  for (const invalid of [
    null,
    { items: [null] },
    { items: [{}] },
    { items: Array(31).fill({ name: "Gin" }) },
  ])
    assert.throws(() => parseDraft(invalid));
  const draft = parseDraft({
    ...sample,
    items: [{ name: "Lemon", q: -1, unit: "mystery" }],
  });
  assert.deepEqual(draft.items, [{ name: "Lemon", q: null, unit: "" }]);
  assert.throws(() => recipe(draft, drinks));
  const converted = recipe(
    parseDraft({ ...sample, items: [{ name: "Bourbon", q: 9, unit: "cl" }] }),
    drinks,
  );
  assert.equal(amount(converted.items[0], 1, false), "45 ml");
});

test("device backup restores legacy names to persistent recipe IDs without losing a profile", async () => {
  const { restoreDevice } = await import("./src/model.ts");
  const old = structuredClone(seed);
  delete old.imports;
  old.people[0].history = ["Old Fashioned"];
  old.people[1].notes = {
    "Old Fashioned": "A note",
    "Old special": "Keep this",
  };
  const restored = restoreDevice(old);
  assert.deepEqual(restored.people[0].history, ["drink-001"]);
  assert.deepEqual(restored.people[1].notes, {
    "drink-001": "A note",
    "legacy-Old special": "Keep this",
  });
  assert.deepEqual(restoreDevice(restored), restored);
  assert.equal(new Set(drinks.map((d) => d.id)).size, drinks.length);
});

test("service worker only handles uncredentialed, same-origin public asset requests", async () => {
  const { readFileSync } = await import("node:fs");
  const { runInNewContext } = await import("node:vm");
  const origin = "https://cabinet.test";
  const listeners = {};
  runInNewContext(readFileSync("public/sw.js", "utf8"), {
    URL,
    location: { origin },
    FILES: ["/", "/fox.svg"],
    self: {
      addEventListener(name, listener) {
        listeners[name] = listener;
      },
    },
    caches: { match: async () => new Response("asset") },
  });
  function handled(path, init) {
    let matched = false;
    listeners.fetch({
      request: new Request(new URL(path, origin), init),
      respondWith() {
        matched = true;
      },
    });
    return matched;
  }
  assert.ok(handled("/fox.svg"));
  for (const path of [
    "/.netlify/functions/bar",
    "/.netlify/functions/scan",
    "/?code=sample",
    "https://tenant.test/",
  ])
    assert.equal(handled(path), false);
  assert.equal(
    handled("/", { headers: { authorization: "Bearer fixture" } }),
    false,
  );
  assert.equal(handled("/", { method: "POST" }), false);
});
