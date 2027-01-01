import catalogue from "./drinks.json" with { type: "json" };
import { units } from "./import.ts";
import { defaultPhoto, validPhotoId } from "./photos.ts";

export type Entry = { name: string; q: number; unit: string };
export type Drink = {
  id: string;
  baseId?: string;
  steps?: string[];
  name: string;
  pic: number;
  photoId?: number;
  taste: string;
  method: string;
  items: Entry[];
  finish: string;
  kind: string;
  source: string;
};
export type Profile = {
  name: string;
  hidden?: string[];
  fav: string[];
  ratings: Record<string, number>;
  notes: Record<string, string>;
  history: string[];
};
export type RecipeEdit = Pick<
  Drink,
  "id" | "name" | "items" | "finish" | "photoId"
> & {
  steps: string[];
};
export type Cabinet = {
  stock: string[];
  list: string[];
  imports: Drink[];
  overrides?: RecipeEdit[];
};
export type Bar = Cabinet & { people: Profile[] };
export const profile = (name: string): Profile => ({
  name,
  fav: [],
  ratings: {},
  notes: {},
  history: [],
});
export const seed: Bar = {
  imports: [],
  stock: [
    "Bourbon",
    "St-Germain",
    "Vodka",
    "Rye",
    "Mezcal",
    "Tequila",
    "Cointreau",
    "Sweet vermouth",
    "Angostura",
    "Agave",
  ],
  list: [],
  people: [profile("Host"), profile("Guest")],
};
const text = (x: unknown): x is string =>
  typeof x === "string" && !!x.trim() && !x.includes("\0");
const strings = (x: unknown): x is string[] =>
  Array.isArray(x) && x.every(text);
const record = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
export function exact(
  x: unknown,
  keys: string[],
): x is Record<string, unknown> {
  return (
    record(x) &&
    Object.keys(x).length === keys.length &&
    keys.every((k) => Object.hasOwn(x, k))
  );
}
const importedId = (id: string) =>
  /^(import-[a-f0-9-]{36}|legacy-.+)$/s.test(id);
const recipeId = (id: string) => /^drink-\d{3}$/.test(id) || importedId(id);
const originals = new Map(catalogue.map((d) => [d.id, d]));
export function original(id: string): Drink | undefined {
  return originals.get(id);
}
const optional = (x: Record<string, unknown>, key: string) =>
  Object.hasOwn(x, key) ? [key] : [];
export function validProfile(p: unknown, requireIds = false): p is Profile {
  return (
    record(p) &&
    exact(p, [
      "name",
      "fav",
      "history",
      "notes",
      "ratings",
      ...optional(p, "hidden"),
    ]) &&
    (p.hidden === undefined ||
      (strings(p.hidden) && p.hidden.every(recipeId))) &&
    text(p.name) &&
    strings(p.fav) &&
    strings(p.history) &&
    record(p.notes) &&
    record(p.ratings) &&
    Object.values(p.notes).every(
      (s) => typeof s === "string" && !s.includes("\0"),
    ) &&
    Object.values(p.ratings).every(
      (n) => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5,
    ) &&
    (!requireIds ||
      [
        ...p.fav,
        ...p.history,
        ...Object.keys(p.notes),
        ...Object.keys(p.ratings),
      ].every(recipeId))
  );
}

function validContents(d: Record<string, unknown>) {
  return (
    text(d.name) &&
    (!Object.hasOwn(d, "photoId") || validPhotoId(d.photoId)) &&
    text(d.finish) &&
    strings(d.steps) &&
    d.steps.length > 0 &&
    Array.isArray(d.items) &&
    d.items.length > 0 &&
    d.items.length <= 30 &&
    d.items.every(
      (i: unknown) =>
        exact(i, ["name", "q", "unit"]) &&
        text(i.name) &&
        text(i.unit) &&
        units.includes(i.unit) &&
        typeof i.q === "number" &&
        Number.isFinite(i.q) &&
        i.q > 0 &&
        i.q <= 300000,
    )
  );
}

// Always reserve catalogue names, so restoring an original cannot create a duplicate.
function validRecipes(imports: unknown, overrides: unknown, legacy: boolean) {
  if (!Array.isArray(imports) || !Array.isArray(overrides)) return false;
  const names = new Set(catalogue.map((d) => d.name.toLowerCase()));
  const ids = new Set<string>();
  const contents = ["name", "finish", "steps", "items"];
  for (const d of overrides) {
    if (
      !record(d) ||
      !exact(d, ["id", ...contents, ...optional(d, "photoId")]) ||
      !text(d.id) ||
      ids.has(d.id) ||
      !validContents(d) ||
      !text(d.name)
    )
      return false;
    const base = original(d.id);
    const name = d.name.trim().toLowerCase();
    if (!base || (name !== base.name.toLowerCase() && names.has(name)))
      return false;
    names.add(name);
    ids.add(d.id);
  }
  return imports.every((d: unknown) => {
    if (!record(d) || !text(d.name) || !validContents(d)) return false;
    const fields = [
      ...contents,
      "kind",
      "source",
      "method",
      "taste",
      "pic",
      ...optional(d, "photoId"),
      ...optional(d, "baseId"),
    ];
    const name = d.name.trim().toLowerCase();
    if (names.has(name)) return false;
    names.add(name);
    const id = legacy && d.id === undefined ? "legacy-" + d.name : d.id;
    if (!text(id) || !importedId(id) || ids.has(id)) return false;
    ids.add(id);
    return (
      exact(d, [...fields, ...optional(d, "id")]) &&
      (d.baseId === undefined || (text(d.baseId) && originals.has(d.baseId))) &&
      d.kind === "Imported" &&
      d.source === "imported" &&
      d.method === "custom" &&
      d.taste === "Custom" &&
      d.pic === defaultPhoto
    );
  });
}

export function validCabinet(x: unknown): x is Cabinet {
  return (
    record(x) &&
    exact(x, ["stock", "list", "imports", ...optional(x, "overrides")]) &&
    strings(x.stock) &&
    strings(x.list) &&
    validRecipes(x.imports, x.overrides === undefined ? [] : x.overrides, false)
  );
}

type Backup = Omit<Bar, "imports"> & {
  imports?: (Omit<Drink, "id"> & { id?: string })[];
};
export function valid(x: unknown): x is Backup {
  return (
    record(x) &&
    exact(x, [
      "stock",
      "list",
      "people",
      ...optional(x, "overrides"),
      ...(x.imports === undefined ? [] : ["imports"]),
    ]) &&
    strings(x.stock) &&
    strings(x.list) &&
    validRecipes(
      x.imports === undefined ? [] : x.imports,
      x.overrides === undefined ? [] : x.overrides,
      true,
    ) &&
    Array.isArray(x.people) &&
    x.people.length === 2 &&
    x.people.every((p) => validProfile(p))
  );
}

// Preserve unknown legacy references even if their recipes are no longer installed.
export function restoreDevice(x: unknown): Bar {
  if (!valid(x)) throw Error("Invalid backup");
  const imports = (x.imports ?? []).map((d) => ({
    ...d,
    id: d.id ?? "legacy-" + d.name,
  }));
  const names = new Map([...catalogue, ...imports].map((d) => [d.name, d.id]));
  const ref = (name: string) =>
    names.get(name) ?? (recipeId(name) ? name : "legacy-" + name);
  const remap = <T>(dict: Record<string, T>) =>
    Object.fromEntries(Object.entries(dict).map(([k, v]) => [ref(k), v]));
  const people = x.people.map((p) => ({
    name: p.name,
    ...(p.hidden && { hidden: p.hidden }),
    fav: p.fav.map(ref),
    history: p.history.map(ref),
    notes: remap(p.notes),
    ratings: remap(p.ratings),
  }));
  return {
    stock: x.stock,
    list: x.list,
    imports,
    people,
    ...(x.overrides && { overrides: x.overrides }),
  };
}

export function cabinetOf({ stock, list, imports, overrides }: Bar): Cabinet {
  return { stock, list, imports, ...(overrides && { overrides }) };
}
export function missing(d: Drink, s: string[]) {
  return d.items
    .map((i) => i.name)
    .filter(
      (k) =>
        k !== "Water" &&
        !s.includes(k) &&
        !(k === "Triple sec" && s.includes("Cointreau")),
    );
}
export function amount(i: Entry, n: number, oz: boolean) {
  const convert = oz && i.unit === "ml";
  const value = +((i.q * n) / (convert ? 29.57353 : 1)).toFixed(2);
  const plural: Record<string, string> = {
    dash: "dashes",
    pinch: "pinches",
    leaf: "leaves",
    sprig: "sprigs",
  };
  return (
    value +
    " " +
    (convert ? "oz" : value > 1 ? plural[i.unit] || i.unit : i.unit)
  );
}
