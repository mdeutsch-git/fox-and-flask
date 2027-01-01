import catalogue from "./drinks.json" with { type: "json" };
import { original, type Bar, type Cabinet, type Drink } from "./model.ts";
import { directions } from "./methods.ts";

export function library({ imports, overrides = [] }: Cabinet) {
  const edits = new Map(overrides.map((edit) => [edit.id, edit]));
  const all: Drink[] = [
    ...catalogue.map((d) => ({ ...d, ...edits.get(d.id) })),
    ...imports,
  ];
  return { all, edited: (d: Drink) => edits.has(d.id) };
}

export function picture(d: Drink) {
  // Legacy copies carry the import placeholder in pic and inherit the original.
  if (d.photoId !== undefined) return d.photoId;
  return d.baseId ? (original(d.baseId)?.pic ?? d.pic) : d.pic;
}

export function related(d: Drink, other: Drink) {
  if (d.id === other.id) return false;
  if (d.baseId || other.baseId)
    return (d.baseId ?? d.id) === (other.baseId ?? other.id);
  return (
    !["house", "zero", "imported"].includes(d.source) &&
    d.source.replace("rye-", "") === other.source.replace("rye-", "")
  );
}

// Save only editable fields for built-ins. All other attributes come from the catalogue.
export function saveRecipe(bar: Cabinet, drink: Drink): Partial<Cabinet> {
  const { id, name, items, finish } = drink;
  if (original(id)) {
    const overrides = (bar.overrides ?? []).filter((x) => x.id !== id);
    return {
      overrides: [
        ...overrides,
        {
          id,
          name,
          items,
          finish,
          steps: directions(drink),
          ...(drink.photoId !== undefined && { photoId: drink.photoId }),
        },
      ],
    };
  }
  const imports = bar.imports.some((x) => x.id === id)
    ? bar.imports.map((x) => (x.id === id ? drink : x))
    : [...bar.imports, drink];
  return { imports };
}

export function deleteRecipe(bar: Bar, id: string): Partial<Bar> {
  return {
    imports: bar.imports.filter((x) => x.id !== id),
    people: bar.people.map((p) => {
      const ratings = { ...p.ratings },
        notes = { ...p.notes };
      delete ratings[id];
      delete notes[id];
      return {
        ...p,
        ratings,
        notes,
        fav: p.fav.filter((x) => x !== id),
        history: p.history.filter((x) => x !== id),
        ...(p.hidden && { hidden: p.hidden.filter((x) => x !== id) }),
      };
    }),
  };
}
