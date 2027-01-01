import type { Drink } from "./model.ts";
import catalogue from "./drinks.json" with { type: "json" };
import { directions } from "./methods.ts";
import { defaultPhoto, validPhotoId } from "./photos.ts";
export const units = [
  "ml",
  "oz",
  "tsp",
  "tbsp",
  "dash",
  "drop",
  "pinch",
  "whole",
  "sprig",
  "leaf",
  "slice",
  "piece",
  "cup",
  "cl",
  "g",
];
type Row = { name: string; q: number | null; unit: string };
export type Draft = {
  name: string;
  photoId?: number;
  items: Row[];
  steps: string[];
  finish: string;
  warnings: string[];
  servings: number | null;
};
const str = (a: unknown, n = 120) =>
  typeof a === "string"
    ? a
        .replaceAll("\0", "")
        .trim()
        .slice(0, n)
        .replace(/[\ud800-\udfff]/gu, "�")
    : "";
const positive = (x: unknown) =>
  typeof x === "number" && Number.isFinite(x) && x > 0 && x <= 10000 ? x : null;
const lines = (a: unknown) =>
  Array.isArray(a)
    ? a
        .slice(0, 20)
        .map((x) => str(x, 600))
        .filter(Boolean)
    : [];
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
export function parseDraft(a: unknown): Draft {
  if (
    !object(a) ||
    !Array.isArray(a.items) ||
    !a.items.length ||
    a.items.length > 30
  )
    throw Error("Invalid recipe");
  const items = a.items.map((row: unknown) => {
    if (!object(row)) throw Error("Invalid ingredient");
    return {
      name: str(row.name),
      q: positive(row.q),
      unit:
        typeof row.unit === "string" && units.includes(row.unit)
          ? row.unit
          : "",
    };
  });
  if (!items.some((item) => item.name)) throw Error("No readable ingredients");
  return {
    name: str(a.name),
    items,
    steps: lines(a.steps),
    finish: str(a.finish, 250),
    warnings: lines(a.warnings),
    servings: positive(a.servings),
  };
}
export type RecipeAction = { mode: "edit" | "copy"; drink: Drink };
const key = (s: string) => s.trim().toLowerCase();

function taken(name: string, all: Drink[], except?: string) {
  const target = key(name);
  return [...catalogue, ...all].some(
    (d) => d.id !== except && key(d.name) === target,
  );
}

export function recipeDraft(
  { drink, mode }: RecipeAction,
  all: Drink[],
): Draft {
  let name = drink.name;
  if (mode === "copy") {
    const prefix = ("My " + name).slice(0, 115).trimEnd();
    name = prefix;
    for (let n = 2; taken(name, all); n++) name = prefix + " " + n;
  }
  return {
    name,
    ...(drink.photoId !== undefined && { photoId: drink.photoId }),
    servings: 1,
    items: drink.items.map((i) => ({ ...i })),
    finish: drink.finish,
    steps: [...directions(drink)],
    warnings: [],
  };
}

export function recipe(x: Draft, all: Drink[], action?: RecipeAction): Drink {
  const editing = action?.mode === "edit" ? action.drink : undefined;
  if (x.photoId !== undefined && !validPhotoId(x.photoId))
    throw Error("Choose a photo from the recipe gallery.");
  if (
    !x.name.trim() ||
    taken(x.name, all, editing?.id) ||
    ["__proto__", "constructor", "prototype"].includes(key(x.name))
  )
    throw Error("Choose a unique recipe name.");
  if (
    !x.servings ||
    !Number.isInteger(x.servings) ||
    x.servings > 100 ||
    x.servings < 1
  )
    throw Error("Confirm how many servings the original recipe makes.");
  if (!x.steps.some((s) => s.trim()))
    throw Error("Enter the mixing instructions.");
  if (!x.items.length || x.items.length > 30)
    throw Error("Include 1–30 ingredients.");
  const known = all.flatMap((d) => d.items.map((i) => i.name));
  const items = x.items.map((i) => {
    if (!i.name.trim() || !positive(i.q) || !units.includes(i.unit))
      throw Error("Check the ingredient names, quantities and units.");
    const name = known.find((n) => key(n) === key(i.name)) || i.name.trim();
    const scale = i.unit === "oz" ? 29.57353 : i.unit === "cl" ? 10 : 1;
    const q = (i.q! * scale) / x.servings!;
    if (q < 0.01) throw Error("Use a smaller unit for " + name + ".");
    return { name, q, unit: scale === 1 ? i.unit : "ml" };
  });
  const content = {
    name: x.name.trim(),
    ...(x.photoId !== undefined && { photoId: x.photoId }),
    finish: x.finish.trim() || "As desired",
    items,
    steps: x.steps.map((s) => s.trim()).filter(Boolean),
  };
  if (editing) return { ...editing, ...content };
  const source = action?.drink;
  const baseId = source?.source === "imported" ? source.baseId : source?.id;
  return {
    id: "import-" + crypto.randomUUID(),
    ...(baseId && { baseId }),
    ...content,
    kind: "Imported",
    pic: defaultPhoto,
    source: "imported",
    method: "custom",
    taste: "Custom",
  };
}
