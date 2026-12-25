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
