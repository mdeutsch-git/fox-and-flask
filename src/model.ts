export type Entry = { name: string; q: number; unit: string };
export type Drink = {
  name: string;
  pic: number;
  taste: string;
  method: string;
  items: Entry[];
  finish: string;
  kind: string;
  source: string;
};
export type Profile = {
  name: string;
  fav: string[];
  ratings: Record<string, number>;
  notes: Record<string, string>;
  history: string[];
};
export type Bar = { stock: string[]; list: string[]; people: Profile[] };
const profile = (name: string): Profile => ({
  name,
  fav: [],
  ratings: {},
  notes: {},
  history: [],
});
export const seed: Bar = {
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
const strings = (x: unknown) =>
  Array.isArray(x) && x.every((s) => typeof s === "string");
const record = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
export function valid(x: unknown): x is Bar {
  return (
    record(x) &&
    strings(x.stock) &&
    strings(x.list) &&
    Array.isArray(x.people) &&
    x.people.length === 2 &&
    x.people.every(
      (p: unknown) =>
        record(p) &&
        typeof p.name === "string" &&
        p.name.trim() &&
        strings(p.fav) &&
        strings(p.history) &&
        record(p.notes) &&
        record(p.ratings) &&
        Object.values(p.notes).every((s) => typeof s === "string") &&
        Object.values(p.ratings).every(
          (n) =>
            typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 5,
        ),
    )
  );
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
