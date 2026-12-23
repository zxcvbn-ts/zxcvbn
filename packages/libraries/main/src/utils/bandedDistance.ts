// Compute only the cells within maxDistance of the diagonal. A path with
// at most maxDistance edits cannot leave this band.

// Reuse two rows between calls, growing them only when needed.
let rows = [new Int32Array(64), new Int32Array(64)]

const prepareRows = (wordLength: number, band: number) => {
  // Column zero and a sentinel to the right of the band need two extra cells.
  const length = wordLength + 2
  if (rows[0].length < length) {
    rows = [new Int32Array(2 * length), new Int32Array(2 * length)]
  }
  for (let column = 0; column <= wordLength; column += 1) {
    rows[0][column] = column <= band ? column : band + 1
  }
  return rows
}

// Return the minimum cost in this row, capped at band + 1.
const fillRow = (
  previous: Int32Array,
  current: Int32Array,
  word: string[],
  character: string,
  row: number,
  band: number,
  // eslint-disable-next-line max-params
) => {
  const start = Math.max(1, row - band)
  const end = Math.min(word.length, row + band)
  // Include column zero when it is in the band. Otherwise the left
  // boundary, like the right one, must mask stale values from earlier rows.
  let minimum = row <= band ? row : band + 1
  current[start - 1] = minimum
  current[end + 1] = band + 1
  for (let column = start; column <= end; column += 1) {
    const deletion = previous[column] + 1
    const insertion = current[column - 1] + 1
    const diagonal =
      previous[column - 1] + (character === word[column - 1] ? 0 : 1)
    current[column] = Math.min(deletion, insertion, diagonal)
    minimum = Math.min(minimum, current[column])
  }
  return minimum
}

// entryLength is the dictionary's code point count. Return Infinity if the
// Levenshtein distance exceeds maxDistance.
export const bandedDistance = (
  word: string[],
  entry: string,
  entryLength: number,
  maxDistance: number,
  // eslint-disable-next-line max-params
) => {
  const band = Math.min(
    Math.floor(maxDistance),
    Math.max(word.length, entryLength),
  )
  // with a NaN maxDistance no cell would be filled, and the result would be
  // whatever an earlier call left in the rows. No distance is within it.
  if (Number.isNaN(band) || Math.abs(word.length - entryLength) > band) {
    return Infinity
  }
  let [previous, current] = prepareRows(word.length, band)
  // Iterate by code point without building an array for each comparison.
  let row = 0
  for (const character of entry) {
    row += 1
    // Every path crosses this row, and further edits cannot lower its cost.
    if (fillRow(previous, current, word, character, row, band) > band) {
      return Infinity
    }
    // a plain swap, destructuring would allocate an array for every row
    const filled = current
    current = previous
    previous = filled
  }
  const distance = previous[word.length]
  return distance > band ? Infinity : distance
}
