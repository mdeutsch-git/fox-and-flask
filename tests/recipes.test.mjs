import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import catalogue from "../src/drinks.json" with { type: "json" };
import {
  cabinetOf,
  missing,
  seed,
  restoreDevice,
  validCabinet,
  validProfile,
} from "../src/model.ts";
import { parseDraft, recipe, recipeDraft } from "../src/import.ts";
import { photoNames } from "../src/photos.ts";
import {
  deleteRecipe,
  library,
  picture,
  related,
  saveRecipe,
} from "../src/library.ts";
import { directions } from "../src/methods.ts";

test("only a user choice can set a gallery photo and every option survives a backup", () => {
  const draft = parseDraft({
    name: "House highball",
    servings: 1,
    items: [{ name: "Soda", q: 90, unit: "ml" }],
    steps: ["Stir."],
    photoId: 2,
  });
  assert.equal(draft.photoId, undefined);
  assert.equal(picture(recipe(draft, catalogue)), 5);
  assert.equal(photoNames.length, 16);
  for (const photoId of photoNames.keys()) {
    assert.ok(
      existsSync(new URL("../public/" + photoId + ".webp", import.meta.url)),
    );
    const drink = recipe({ ...draft, photoId }, catalogue);
    const bar = { ...seed, ...saveRecipe(seed, drink) };
    const restored = restoreDevice(JSON.parse(JSON.stringify(bar)));
    assert.equal(picture(restored.imports[0]), photoId);
    assert.ok(validCabinet(cabinetOf(restored)));
  }
});

test("copies inherit the current photo and can independently pick the import default", () => {
  const drink = catalogue[0];
  const edit = { mode: "edit", drink };
  const changed = recipe(
    { ...recipeDraft(edit, catalogue), photoId: 11 },
    catalogue,
    edit,
  );
  const bar = { ...seed, ...saveRecipe(seed, changed) };
  const { all } = library(restoreDevice(JSON.parse(JSON.stringify(bar))));
  assert.equal(picture(all[0]), 11);
  const copy = { mode: "copy", drink: all[0] };
  const draft = recipeDraft(copy, all);
  assert.equal(picture(recipe(draft, all, copy)), 11);
  const version = recipe({ ...draft, photoId: 5 }, all, copy);
  assert.equal(version.baseId, drink.id);
  assert.equal(picture(version), 5);
  assert.equal(picture(all[0]), 11);
  const restored = library({ ...bar, overrides: [], imports: [version] });
  assert.equal(picture(restored.all[0]), drink.pic);
  assert.equal(picture(restored.all.at(-1)), 5);
});

test("custom recipes and menu edits reject photo references outside the gallery", () => {
  const basic = cabinetOf(seed);
  const [edit] = saveRecipe(basic, catalogue[0]).overrides;
  const copy = { mode: "copy", drink: catalogue[0] };
  const draft = recipeDraft(copy, catalogue);
  const version = recipe(draft, catalogue, copy);
  for (const photoId of [
    -1,
    16,
    2.5,
    "1",
    "https://example.invalid/photo",
    null,
  ]) {
    assert.throws(
      () => recipe({ ...draft, photoId }, catalogue, copy),
      /gallery/,
    );
    assert.equal(
      validCabinet({ ...basic, imports: [{ ...version, photoId }] }),
      false,
    );
    assert.equal(
      validCabinet({ ...basic, overrides: [{ ...edit, photoId }] }),
      false,
    );
  }
});

test("all built-ins can be edited and copied as one serving with their original directions", () => {
  for (const drink of catalogue) {
    const edit = { mode: "edit", drink };
    const draft = recipeDraft(edit, catalogue);
    assert.equal(draft.servings, 1);
    assert.deepEqual(draft.steps, directions(drink));
    const saved = recipe(draft, catalogue, edit);
    assert.equal(saved.id, drink.id);
    assert.deepEqual(saved.items, drink.items);
    assert.deepEqual(saved.steps, directions(drink));
    const copy = { mode: "copy", drink };
    const version = recipe(recipeDraft(copy, catalogue), catalogue, copy);
    assert.notEqual(version.id, drink.id);
    assert.notEqual(version.name, drink.name);
    assert.deepEqual(version.items, drink.items);
    assert.equal(picture(version), drink.pic);
    assert.ok(related(version, drink));
    assert.ok(validCabinet({ ...cabinetOf(seed), imports: [version] }));
  }
});

test("edits, independent copies, profile references and hidden IDs round trip through a device backup", () => {
  const bar = structuredClone(seed);
  const drink = catalogue[0];
  const edit = { mode: "edit", drink };
  const draft = recipeDraft(edit, catalogue);
  draft.items[0] = { name: "Rum", q: 12, unit: "cl" };
  draft.name = "Rum Old Fashioned";
  draft.servings = 2;
  draft.steps = ["Stir gently."];
  draft.finish = "Lime";
  const changed = recipe(draft, catalogue, edit);
  Object.assign(bar, saveRecipe(bar, changed));
  const { all, edited } = library(bar);
  assert.equal(all.length, catalogue.length);
  assert.ok(edited(all[0]));
  assert.deepEqual(all[0], changed);
  assert.equal(all[0].items[0].q, 60);
  assert.ok(missing(all[0], seed.stock).includes("Rum"));
  assert.equal(drink.items[0].name, "Bourbon");
  const copy = { mode: "copy", drink: changed };
  const version = recipe(recipeDraft(copy, all), all, copy);
  Object.assign(bar, saveRecipe(bar, version));
  const anotherDraft = recipeDraft(copy, library(bar).all);
  assert.notEqual(anotherDraft.name, version.name);
  Object.assign(bar.people[0], {
    fav: [drink.id],
    notes: { [drink.id]: "Keep" },
    ratings: { [drink.id]: 5 },
    history: [drink.id],
    hidden: [drink.id, version.id],
  });
  assert.deepEqual(restoreDevice(JSON.parse(JSON.stringify(bar))), bar);
  assert.equal(bar.people[1].hidden, undefined);
  assert.equal(cabinetOf(bar).hidden, undefined);
  const restored = { ...bar, overrides: [] };
  assert.deepEqual(library(restored).all[0], drink);
  assert.deepEqual(library(restored).all.at(-1), version);
  assert.deepEqual(deleteRecipe(restored, version.id).people[0].hidden, [
    drink.id,
  ]);
});

test("editing a custom recipe replaces it by ID and refuses duplicate or reserved names", () => {
  const copy = { mode: "copy", drink: catalogue[0] };
  const version = recipe(recipeDraft(copy, catalogue), catalogue, copy);
  const renamed = { ...catalogue[0], name: "House Old Fashioned" };
  const bar = { ...seed, imports: [version], ...saveRecipe(seed, renamed) };
  const { all } = library(bar);
  const edit = { mode: "edit", drink: version };
  const draft = recipeDraft(edit, all);
  for (const name of ["Old Fashioned", " house OLD fashioned ", "Manhattan"]) {
    assert.throws(() => recipe({ ...draft, name }, all, edit), /unique/);
  }
  const saved = recipe({ ...draft, name: "Personal favourite" }, all, edit);
  assert.equal(saved.id, version.id);
  assert.equal(saved.baseId, version.baseId);
  assert.deepEqual(saveRecipe(bar, saved).imports, [saved]);
  assert.ok(validCabinet(cabinetOf({ ...bar, imports: [saved] })));
});

test("malformed overrides, forged metadata and hidden lists outside a profile are rejected", () => {
  const basic = cabinetOf(seed);
  const [edit] = saveRecipe(basic, catalogue[0]).overrides;
  for (const overrides of [
    null,
    {},
    [edit, edit],
    [{ ...edit, id: "drink-999" }],
    [{ ...edit, steps: [] }],
    [{ ...edit, items: [{ name: "Rum", q: 0, unit: "ml" }] }],
    [{ ...edit, name: catalogue[1].name }],
    [{ ...edit, pic: 42 }],
    [{ ...edit, people: seed.people }],
    [{ ...edit, notes: {} }],
  ]) {
    assert.equal(validCabinet({ ...basic, overrides }), false);
  }
  assert.equal(validCabinet({ ...basic, hidden: [edit.id] }), false);
  for (const hidden of [null, {}, [5], ["Old Fashioned"]])
    assert.equal(validProfile({ ...seed.people[0], hidden }, true), false);
  const copy = { mode: "copy", drink: catalogue[0] };
  const drink = recipe(recipeDraft(copy, catalogue), catalogue, copy);
  assert.equal(
    validCabinet({ ...basic, imports: [{ ...drink, baseId: "drink-999" }] }),
    false,
  );
});
