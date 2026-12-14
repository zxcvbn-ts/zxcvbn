import { distance } from 'fastest-levenshtein'
import { countCharacters, isHighSurrogate } from './helper'

// fastest-levenshtein compares UTF-16 code units, which would count a
// character outside the BMP (eg. an emoji) as two edits. Such a character of
// the password is replaced with this one code unit instead, a noncharacter
// that doesn't match anything in an entry without it.
const PLACEHOLDER = '\uffff'

// for an entry with characters outside the BMP, or the placeholder
const codePointDistance = (first: string[], second: string[]) => {
  let previousRow = Array.from(
    { length: second.length + 1 },
    (_, index) => index,
  )
  first.forEach((firstCharacter, firstIndex) => {
    const row = [firstIndex + 1]
    second.forEach((secondCharacter, secondIndex) => {
      row.push(
        Math.min(
          previousRow[secondIndex + 1] + 1,
          row[secondIndex] + 1,
          previousRow[secondIndex] +
            (firstCharacter === secondCharacter ? 0 : 1),
        ),
      )
    })
    previousRow = row
  })
  return previousRow[second.length]
}

// the distance between the password and an entry of entryLength characters
const createGetDistance = (password: string) => {
  const passwordCharacters = Array.from(password)
  const hasSurrogatePairs = password.length !== passwordCharacters.length
  const passwordCodeUnits = hasSurrogatePairs
    ? passwordCharacters
        .map((character) => (character.length > 1 ? PLACEHOLDER : character))
        .join('')
    : password
  return (entry: string, entryLength: number) =>
    entry.length === entryLength &&
    !(hasSurrogatePairs && entry.includes(PLACEHOLDER))
      ? distance(passwordCodeUnits, entry)
      : codePointDistance(passwordCharacters, Array.from(entry))
}

// the characters an attacker tries for an inserted or substituted character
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

// The levenshtein table of entry (rows) and word (columns), row by row: the
// fewest edits that turn a prefix of entry into a prefix of word, and of the
// alignments with that many edits, the fewest character variations. A
// deletion only has to be placed, an insertion or substitution also picks
// its character.
// eslint-disable-next-line max-statements
const getEditVariations = (word: string[], entry: string[]) => {
  const columns = word.length + 1
  const size = (entry.length + 1) * columns
  const distances = new Int32Array(size)
  const variations = new Float64Array(size)
  const characterVariations = word.map(getCharacterVariations)
  variations[0] = 1
  for (let column = 1; column < columns; column += 1) {
    distances[column] = column
    variations[column] =
      variations[column - 1] * characterVariations[column - 1]
  }
  for (let row = 1; row <= entry.length; row += 1) {
    distances[row * columns] = row
    variations[row * columns] = 1
    for (let column = 1; column < columns; column += 1) {
      const cell = row * columns + column
      const above = cell - columns
      const added = characterVariations[column - 1]
      const isSame = entry[row - 1] === word[column - 1]
      // a deletion, an insertion and the diagonal
      const [distance, variation] = [
        [distances[above] + 1, variations[above]],
        [distances[cell - 1] + 1, variations[cell - 1] * added],
        isSame
          ? [distances[above - 1], variations[above - 1]]
          : [distances[above - 1] + 1, variations[above - 1] * added],
      ].reduce((best, candidate) =>
        candidate[0] < best[0] ||
        (candidate[0] === best[0] && candidate[1] < best[1])
          ? candidate
          : best,
      )
      distances[cell] = distance
      variations[cell] = variation
    }
  }
  return { distance: distances[size - 1], variations: variations[size - 1] }
}

// How many strings an attacker tries for each dictionary entry to reach word,
// a string with as many edits from entry: where the edits go, times the
// characters each inserts or substitutes. 1 for entry itself.
export const getLevenshteinVariations = (word: string, entry: string) => {
  if (word === entry) {
    return 1
  }
  const wordCharacters = Array.from(word)
  const entryCharacters = Array.from(entry)
  const { distance, variations } = getEditVariations(
    wordCharacters,
    entryCharacters,
  )
  const length = Math.max(wordCharacters.length, entryCharacters.length)
  return Math.max(1, choose(length, distance)) * variations
}

// A bit for each character (code point) a string contains, several characters
// share a bit. Each character only one of two strings contains takes an edit,
// so comparing their masks rules out most entries without the distance.
// 30 bits keep the values small integers, with 32 V8 runs the bit operations
// slower than the distance itself.
const getCharacterMask = (string: string) => {
  let mask = 0
  for (let index = 0; index < string.length; index += 1) {
    const code = string.charCodeAt(index)
    // skip the high surrogate, so an emoji only sets the bit of its low one
    if (!isHighSurrogate(code)) {
      mask |= 1 << (code % 30)
    }
  }
  return mask
}

// more than limit bits of value are set
const hasMoreBits = (value: number, limit: number) => {
  let rest = value
  for (let count = 0; count < limit; count += 1) {
    // clear the lowest set bit
    rest &= rest - 1
  }
  return rest !== 0
}

interface EntriesOfLength {
  // sorted by rank, the order they are checked in
  entries: string[]
  ranks: number[]
  // the character mask of each entry
  masks: Int32Array
}

// A dictionary for findLevenshteinEntry
export interface LevenshteinDictionary {
  // every entry once with its rank, in any order
  getEntries: () => { entries: string[]; ranks: number[] }
  getRank: (entry: string) => number | undefined
}

// An entry can only be within the threshold if its length is close to the
// password's, so group the entries by length (in characters, an emoji counts
// as one) and only check those groups.
// Building this means listing every entry, which is expensive for large
// dictionaries. Dictionaries never change after they are built, so do it once
// per object.
const entriesByLengthCache = new WeakMap<
  LevenshteinDictionary,
  Map<number, EntriesOfLength>
>()

// a dictionary lists its entries in any order, so the entries of a group
// aren't always in rank order
const sortByRank = (group: EntriesOfLength) => {
  const { entries, ranks } = group
  if (ranks.every((rank, index) => index === 0 || ranks[index - 1] <= rank)) {
    return
  }
  const order = ranks
    .map((_, index) => index)
    .sort((first, second) => ranks[first] - ranks[second])
  group.entries = order.map((index) => entries[index])
  group.ranks = order.map((index) => ranks[index])
}

const getEntriesByLength = (dictionary: LevenshteinDictionary) => {
  const cached = entriesByLengthCache.get(dictionary)
  if (cached) {
    return cached
  }
  const entriesByLength = new Map<number, EntriesOfLength>()
  const { entries, ranks } = dictionary.getEntries()
  entries.forEach((entry, index) => {
    // an empty entry (eg. from an empty user input) is never a match
    if (entry === '') {
      return
    }
    const length = countCharacters(entry)
    let group = entriesByLength.get(length)
    if (!group) {
      group = { entries: [], ranks: [], masks: new Int32Array(0) }
      entriesByLength.set(length, group)
    }
    group.entries.push(entry)
    group.ranks.push(ranks[index])
  })
  entriesByLength.forEach((group) => {
    sortByRank(group)
    group.masks = Int32Array.from(group.entries, getCharacterMask)
  })
  entriesByLengthCache.set(dictionary, entriesByLength)
  return entriesByLength
}

export interface FoundEntry {
  rank: number
  entry: string
  distance: number
  // rank times getLevenshteinVariations, what the entry costs an attacker
  guesses: number
}

interface FindInGroupOptions {
  password: string
  group: EntriesOfLength
  entryLength: number
  threshold: number
  getDistance: (entry: string, entryLength: number) => number
  passwordMask: number
  found?: FoundEntry
}

// The cheapest entry wins: its rank times the variations of its edits. Every
// entry costs at least its rank, so the search stops at the first entry ranked
// at or after the guesses of the one already found.
const findInGroup = ({
  password,
  group: { entries, ranks, masks },
  entryLength,
  threshold,
  getDistance,
  passwordMask,
  found,
}: FindInGroupOptions) => {
  // a larger threshold than the bits of a mask can't rule out an entry
  const maxDifferentCharacters = Math.min(Math.floor(threshold), 30)
  let best = found
  let stopRank = found ? found.guesses : Infinity
  for (
    let index = 0;
    index < entries.length && ranks[index] < stopRank;
    index += 1
  ) {
    if (
      hasMoreBits(masks[index] & ~passwordMask, maxDifferentCharacters) ||
      hasMoreBits(passwordMask & ~masks[index], maxDifferentCharacters)
    ) {
      continue
    }
    const entry = entries[index]
    const entryDistance = getDistance(entry, entryLength)
    if (entryDistance <= threshold) {
      const guesses = ranks[index] * getLevenshteinVariations(password, entry)
      if (guesses < stopRank) {
        best = { rank: ranks[index], entry, distance: entryDistance, guesses }
        stopRank = guesses
      }
    }
  }
  return best
}

export interface FindLevenshteinDistanceResult {
  levenshteinDistance: number
  levenshteinDistanceEntry: string
}

// The cheapest entry within the threshold, the password itself (with
// passwordRank, its rank in the dictionary) unless a close entry costs fewer
// guesses with its edits
export const findLevenshteinEntry = (
  password: string,
  dictionary: LevenshteinDictionary,
  threshold: number,
  passwordRank: number | undefined,
  // eslint-disable-next-line max-params
): FoundEntry | undefined => {
  const entriesByLength = getEntriesByLength(dictionary)
  const passwordLength = countCharacters(password)
  const getDistance = createGetDistance(password)
  const passwordMask = getCharacterMask(password)
  let found: FoundEntry | undefined =
    passwordRank === undefined
      ? undefined
      : {
          rank: passwordRank,
          entry: password,
          distance: 0,
          guesses: passwordRank,
        }

  const lengthDifference = (entryLength: number) =>
    Math.abs(entryLength - passwordLength)
  // An entry is at least as many edits away as the lengths differ, so only
  // check the lengths within the threshold. Closest first, where a typo most
  // likely is, so a common entry found early lets the others skip more.
  Array.from(entriesByLength.keys())
    .filter((entryLength) => lengthDifference(entryLength) <= threshold)
    .sort((first, second) => lengthDifference(first) - lengthDifference(second))
    .forEach((entryLength) => {
      found = findInGroup({
        password,
        group: entriesByLength.get(entryLength)!,
        entryLength,
        threshold,
        getDistance,
        passwordMask,
        found,
      })
    })
  return found
}

// the state of one password's search in findLevenshteinEntries
interface Search {
  password: string
  length: number
  mask: number
  getDistance: (entry: string, entryLength: number) => number
  found?: FoundEntry
  // where the group of found is in the order findLevenshteinEntry checks the
  // groups in, -1 for the password itself
  foundOrder: number
}

interface FindInGroupForEachOptions {
  group: EntriesOfLength
  entryLength: number
  // the position of the group in entriesByLength, and the number of groups
  groupIndex: number
  groupCount: number
  searches: Search[]
  threshold: number
}

// the rank an entry has to be before to be found by a search: every entry
// costs at least its rank, so the guesses of the most expensive entry found,
// Infinity while a search has found nothing
const getStopRank = (searches: Search[]) =>
  searches.reduce(
    (stopRank, { found }) =>
      Math.max(stopRank, found ? found.guesses : Infinity),
    -Infinity,
  )

// the characters of at least one password, and those of every password
const getSharedMasks = (searches: Search[]) =>
  searches.reduce(
    ({ anyMask, everyMask }, { mask }) => ({
      anyMask: anyMask | mask,
      everyMask: everyMask & mask,
    }),
    { anyMask: 0, everyMask: -1 },
  )

interface FindEntryForEachOptions {
  searches: Search[]
  entry: string
  entryLength: number
  rank: number
  mask: number
  threshold: number
  maxDifferentCharacters: number
  // where the group of the entry is in the order findLevenshteinEntry checks
  // the groups in for the search
  getOrder: (search: Search) => number
}

// The cheapest entry wins, and of two with the same guesses the one
// findLevenshteinEntry finds first, in the group it checks first.
const beatsFound = (search: Search, guesses: number, order: number) =>
  !search.found ||
  guesses < search.found.guesses ||
  (guesses === search.found.guesses && order < search.foundOrder)

// checks the entry for each search, true if one of them found it
const findEntryForEach = ({
  searches,
  entry,
  entryLength,
  rank,
  mask,
  threshold,
  maxDifferentCharacters,
  getOrder,
}: FindEntryForEachOptions) => {
  let foundAny = false
  for (const search of searches) {
    const order = getOrder(search)
    // the entry costs at least its rank
    if (
      beatsFound(search, rank, order) &&
      !hasMoreBits(mask & ~search.mask, maxDifferentCharacters) &&
      !hasMoreBits(search.mask & ~mask, maxDifferentCharacters)
    ) {
      const entryDistance = search.getDistance(entry, entryLength)
      if (entryDistance <= threshold) {
        const guesses = rank * getLevenshteinVariations(search.password, entry)
        if (beatsFound(search, guesses, order)) {
          search.found = { rank, entry, distance: entryDistance, guesses }
          search.foundOrder = order
          foundAny = true
        }
      }
    }
  }
  return foundAny
}

// findInGroup for several passwords at once. An entry with more characters
// than allowed that no password has, or without more than allowed that every
// password has, is too far from all of them, so most entries are ruled out
// once instead of once per password.
const findInGroupForEach = ({
  group: { entries, ranks, masks },
  entryLength,
  groupIndex,
  groupCount,
  searches,
  threshold,
}: FindInGroupForEachOptions) => {
  // a larger threshold than the bits of a mask can't rule out an entry
  const maxDifferentCharacters = Math.min(Math.floor(threshold), 30)
  const { anyMask, everyMask } = getSharedMasks(searches)
  // findLevenshteinEntry checks the groups closest length first, in
  // entriesByLength order for the same difference
  const getOrder = ({ length }: Search) =>
    Math.abs(entryLength - length) * groupCount + groupIndex
  let stopRank = getStopRank(searches)
  for (
    let index = 0;
    index < entries.length && ranks[index] <= stopRank;
    index += 1
  ) {
    const mask = masks[index]
    if (
      hasMoreBits(mask & ~anyMask, maxDifferentCharacters) ||
      hasMoreBits(everyMask & ~mask, maxDifferentCharacters)
    ) {
      continue
    }
    const foundAny = findEntryForEach({
      searches,
      entry: entries[index],
      entryLength,
      rank: ranks[index],
      mask,
      threshold,
      maxDifferentCharacters,
      getOrder,
    })
    // only this loop reads it, so once per entry is enough
    if (foundAny) {
      stopRank = getStopRank(searches)
    }
  }
}

// findLevenshteinEntry of each password, searched together: much faster for
// many similar passwords, like the l33t variants of one password
export const findLevenshteinEntries = (
  passwords: string[],
  dictionary: LevenshteinDictionary,
  threshold: number,
  passwordRanks: (number | undefined)[],
  // eslint-disable-next-line max-params
): (FoundEntry | undefined)[] => {
  // nothing to search, and indexing the dictionary would be wasted
  if (passwords.length === 0) {
    return []
  }
  const entriesByLength = getEntriesByLength(dictionary)
  const searches: Search[] = passwords.map((password, index) => {
    const passwordRank = passwordRanks[index]
    return {
      password,
      length: countCharacters(password),
      mask: getCharacterMask(password),
      getDistance: createGetDistance(password),
      found:
        passwordRank === undefined
          ? undefined
          : {
              rank: passwordRank,
              entry: password,
              distance: 0,
              guesses: passwordRank,
            },
      foundOrder: -1,
    }
  })
  // an entry is at least as many edits away as the lengths differ
  const lengthDifference = (entryLength: number) =>
    Math.min(...searches.map(({ length }) => Math.abs(entryLength - length)))
  const groupCount = entriesByLength.size
  // Closest lengths first, like findLevenshteinEntry, so a common entry
  // found early lets the other groups stop sooner. Ties still go by the
  // position in entriesByLength.
  Array.from(entriesByLength.entries(), ([entryLength, group], groupIndex) => ({
    entryLength,
    group,
    groupIndex,
    difference: lengthDifference(entryLength),
  }))
    .filter(({ difference }) => difference <= threshold)
    .sort((first, second) => first.difference - second.difference)
    .forEach(({ entryLength, group, groupIndex }) => {
      findInGroupForEach({
        group,
        entryLength,
        groupIndex,
        groupCount,
        searches: searches.filter(
          ({ length }) => Math.abs(entryLength - length) <= threshold,
        ),
        threshold,
      })
    })
  return searches.map(({ found }) => found)
}
