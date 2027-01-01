// The array index matches the numbered WebP in public/ and the standalone bundle.
export const photoNames = [
  "Amber cocktail with orange peel",
  "Salted rim with lime",
  "Mint julep in a silver cup",
  "Pink grapefruit highball",
  "Golden sour with foam",
  "Red coupe with cherry",
  "Red cocktail on ice",
  "Mint and lime highball",
  "Martini with olives",
  "Pale yellow coupe",
  "Orange spritz",
  "Copper mug with lime",
  "Espresso cocktail",
  "Creamy pineapple cocktail",
  "Golden lemon highball",
  "Dark highball on ice",
] as const;

export const defaultPhoto = 5;

export function validPhotoId(id: unknown): id is number {
  return (
    typeof id === "number" &&
    Number.isInteger(id) &&
    id >= 0 &&
    id < photoNames.length
  );
}

export function photo(id: number) {
  return (
    (window as Window & { photos?: string[] }).photos?.[id] ??
    "/" + id + ".webp"
  );
}
