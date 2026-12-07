// Units offered for an ingredient. Only units that convert to grams from catalogue data are listed:
// weight always, volume when the product is sold by volume, pieces when it is sold by piece.
// Bags, cans and boxes are left out because the catalogue records no grams per container.
export function acceptedUnits(ingredient, product) {
  const units = ['g', 'kg'];
  if (product?.packageUnit === 'ml') units.push('ml', 'L', 'cups');
  if (product?.packageUnit === 'piece') units.push('pcs');
  return units;
}
