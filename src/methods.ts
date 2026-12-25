import type { Drink } from "./model.ts";
export function directions(d: Drink) {
  if (d.steps) return d.steps;
  const last = d.items.at(-1)!.name;
  const shake = "Shake with plenty of ice for 12–15 seconds.";
  const moves: Record<string, string[]> = {
    old: [
      "Dissolve fine sugar in the water and bitters in a rocks glass.",
      "Add the whiskey and one large cube. Stir for about 25 seconds.",
    ],
    julep: [
      "Lightly press the mint with the water and sweetener in a julep cup.",
      "Add the whiskey and crushed ice. Stir until frosted, then mound more ice on top.",
    ],
    shake: [
      "Combine in a shaker. Dissolve any sugar first.",
      shake,
      "Fine-strain into a chilled coupe.",
    ],
    rocks: [
      "Measure into a shaker, gently pressing any herbs.",
      shake,
      "Fine-strain over fresh ice in a short glass.",
    ],
    build: [
      "Fill a tall glass with ice. Add the ingredients in order, pouring anything sparkling last.",
      "Stir gently to combine.",
    ],
    stir: [
      "Stir with ice in a mixing glass for 25 seconds.",
      "Strain into a chilled cocktail glass.",
    ],
    stirrocks: [
      "Combine in a rocks glass over a large ice cube.",
      "Stir for 20–30 seconds until cold.",
    ],
    fizz: [
      "Set aside the " + last + ". Shake the rest with ice for 12 seconds.",
      "Strain into a tall glass. Top gently with " + last + ".",
    ],
    pour: [
      "Chill the ingredients and a flute.",
      "Pour in order and stir once gently.",
    ],
    float: [
      "Shake everything except the " + last + " with ice.",
      "Strain over crushed ice and drizzle the " + last + " on top.",
    ],
    sun: [
      "Stir tequila and orange juice over ice in a highball glass.",
      "Slowly add grenadine down the inside wall. Let it settle.",
    ],
    hot: [
      "Warm a heatproof glass. Stir the sugar into hot coffee and add whiskey.",
      "Lightly whip cold cream and float it over the back of a spoon.",
    ],
    mojito: [
      "Dissolve sugar in lime juice, then lightly press mint in the mixture.",
      "Add any rum and crushed ice. Top with soda and lift the mint with a spoon.",
    ],
    muddle: [
      "Cut lime into wedges. Press with the sugar in a sturdy glass.",
      "Add crushed ice and cachaça, then stir thoroughly.",
    ],
    swizzle: [
      "Fill a highball with crushed ice. Add the liquids.",
      "Spin a swizzle stick between your palms until the glass frosts.",
    ],
    blend: [
      "Combine in a blender with a cup of crushed ice per serving.",
      "Blend until smooth, then pour into a chilled tall glass.",
    ],
  };
  return moves[d.method];
}
