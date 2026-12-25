// Estimated number of choices for an inserted or substituted character.
const DIGIT_VARIATIONS = 10
const LETTER_VARIATIONS = 26
const OTHER_VARIATIONS = 33

const getCharacterVariations = (character: string) => {
  if (/\d/.test(character)) {
    return DIGIT_VARIATIONS
  }
  return /\p{L}/u.test(character) ? LETTER_VARIATIONS : OTHER_VARIATIONS
}

const choose = (n: number, k: number) => {
  let result = 1
  for (let index = 1; index <= k; index += 1) {
    result = (result * (n - k + index)) / index
  }
  return result
}

const createRow = (length: number) => ({
  distances: new Int32Array(length),
  variations: new Float64Array(length),
})

type Row = ReturnType<typeof createRow>

// Only the previous and current rows are needed. Reuse them between calls.
let rows = [createRow(64), createRow(64)]

const prepareRows = (costs: number[], band: number) => {
  // Leave room for column zero and a sentinel just past the band.
  const length = costs.length + 2
  if (rows[0].distances.length < length) {
    rows = [createRow(2 * length), createRow(2 * length)]
  }
  const { distances, variations } = rows[0]
  const end = Math.min(costs.length, band)
  distances[0] = 0
  variations[0] = 1
  for (let column = 1; column <= end; column += 1) {
    distances[column] = column
    variations[column] = variations[column - 1] * costs[column - 1]
  }
  distances[end + 1] = band + 1
  return rows
}

// Of all paths with the fewest edits, keep the one with the fewest
// variations. A deletion costs no extra character choice.
const fillRow = (
  previous: Row,
  current: Row,
  word: string[],
  costs: number[],
  character: string,
  row: number,
  band: number,
  // eslint-disable-next-line max-params, max-statements
) => {
  const start = Math.max(1, row - band)
  const end = Math.min(word.length, row + band)
  const { distances, variations } = current
  // Set the cells just outside the band to band + 1 so stale values
  // from earlier rows cannot affect the result.
  distances[start - 1] = Math.min(row, band + 1)
  variations[start - 1] = 1
  distances[end + 1] = band + 1
  for (let column = start; column <= end; column += 1) {
    const added = costs[column - 1]
    const same = word[column - 1] === character
    const deletion = previous.distances[column] + 1
    const insertion = distances[column - 1] + 1
    const diagonal = previous.distances[column - 1] + (same ? 0 : 1)
    const best = Math.min(deletion, insertion, diagonal)
    distances[column] = best
    variations[column] = Math.min(
      deletion === best ? previous.variations[column] : Infinity,
      insertion === best ? variations[column - 1] * added : Infinity,
      diagonal === best
        ? previous.variations[column - 1] * (same ? 1 : added)
        : Infinity,
    )
  }
}

// The band must be at least as wide as the Levenshtein distance. The search
// passes the exact distance because every shortest path stays within that
// many columns of the diagonal. Omit it to compute the full table.
export const getLevenshteinVariations = (
  word: string,
  entry: string,
  band = Math.max(word.length, entry.length),
) => {
  if (word === entry) {
    return 1
  }
  const characters = Array.from(word)
  const costs = characters.map(getCharacterVariations)
  let [previous, current] = prepareRows(costs, band)
  let row = 0
  for (const character of entry) {
    row += 1
    fillRow(previous, current, characters, costs, character, row, band)
    const filled = current
    current = previous
    previous = filled
  }
  // Count the possible edit positions as well as the character choices.
  const distance = previous.distances[characters.length]
  return (
    Math.max(1, choose(Math.max(characters.length, row), distance)) *
    previous.variations[characters.length]
  )
}
