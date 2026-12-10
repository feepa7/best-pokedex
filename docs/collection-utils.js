// Ordenação da coleção já cadastrada. Não altera a seleção feita pela integração.
export function comparePokemon(a, b, field, direction) {
  const comparison = field === 'types'
    ? String(a.types).localeCompare(String(b.types), 'en')
    : Number(a[field]) - Number(b[field]);
  return comparison * (direction === 'desc' ? -1 : 1) || a.pokemon_id - b.pokemon_id;
}
