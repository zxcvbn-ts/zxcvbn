// The levenshtein distance, computed only for the cells of the table at most
// maxDistance away from its diagonal: an alignment with at most maxDistance
// edits never leaves them. Larger distances come back as Infinity, which is
// all the levenshtein search needs to know about them.

// two rows of the table, reused between calls and grown when needed, so a
// call allocates nothing
let rows = [new Int32Array(64), new Int32Array(64)]

const getRows = (length: number) => {
  if (rows[0].length < length) {
    rows = [new Int32Array(2 * length), new Int32Array(2 * length)]
  }
  return rows
}

// Fills the cells of row (an entry character) within the band from the
// previous row. The cells just outside the band are set to band + 1,
// above the accepted distance, so the next row never reads a stale value.
const fillRow = (
  previous: Int32Array,
  current: Int32Array,
  word: string[],
  character: string,
  row: number,
  band: number,
  // eslint-disable-next-line max-params
) => {
  const start = Math.max(0, row - band)
  const end = Math.min(word.length, row + band)
  if (start === 0) {
    current[0] = row
  } else {
    current[start - 1] = band + 1
  }
  if (end < word.length) {
    current[end + 1] = band + 1
  }
  for (let column = Math.max(1, start); column <= end; column += 1) {
    const deletion = previous[column] + 1
    const insertion = current[column - 1] + 1
    const diagonal =
      previous[column - 1] + (character === word[column - 1] ? 0 : 1)
    current[column] = Math.min(deletion, insertion, diagonal)
  }
}

export const bandedDistance = (
  word: string[],
  entry: string[],
  maxDistance: number,
) => {
  const band = Math.min(
    Math.floor(maxDistance),
    Math.max(word.length, entry.length),
  )
  // with a NaN maxDistance no cell would be filled, and the result would be
  // whatever an earlier call left in the rows. No distance is within it.
  if (Number.isNaN(band) || Math.abs(word.length - entry.length) > band) {
    return Infinity
  }
  let [previous, current] = getRows(word.length + 2)
  for (let column = 0; column <= word.length; column += 1) {
    previous[column] = column <= band ? column : band + 1
  }
  for (let row = 1; row <= entry.length; row += 1) {
    fillRow(previous, current, word, entry[row - 1], row, band)
    // a plain swap, destructuring would allocate an array for every row
    const filled = current
    current = previous
    previous = filled
  }
  const distance = previous[word.length]
  return distance > band ? Infinity : distance
}
