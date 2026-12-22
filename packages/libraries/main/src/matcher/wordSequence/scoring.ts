import {
  MatchExtended,
  MatchEstimated,
  WordSequenceMatch,
} from '../../types.ts'
import utils from '../../scoring/utils.ts'
import {
  WORD_SEQUENCE_LETTER_GAP_OPTIONS,
  WORD_SEQUENCE_SEPARATOR_CHARS,
} from '../../data/const.ts'

const product = (values: number[]) =>
  values.reduce((result, value) => result * value, 1)

// a gap is made of separators or, for camelCase, a single uppercase letter
const gapOptions = (gap: string) =>
  WORD_SEQUENCE_SEPARATOR_CHARS.has(gap[0])
    ? WORD_SEQUENCE_SEPARATOR_CHARS.size
    : WORD_SEQUENCE_LETTER_GAP_OPTIONS

// picking the gap character, plus how often it is repeated.
// a mixed run like '._' is charged per character
const gapVariations = (gap: string) =>
  new Set(gap).size === 1
    ? gapOptions(gap) * gap.length
    : gapOptions(gap) ** gap.length

// custom matchers registered as wordSequence may not provide separators
const separatorVariations = (separators: string[] = []) => {
  const gaps = separators.filter((gap) => gap !== '')
  if (gaps.length === 0) {
    return 1
  }

  // when only some words are separated, each gap may or may not hold a separator
  const placements =
    gaps.length === separators.length ? 1 : 2 ** separators.length

  // the same separator between every word only has to be guessed once
  if (new Set(gaps).size === 1) {
    return placements * gapVariations(gaps[0])
  }

  // so does a single character, only its run lengths are charged per gap
  if (new Set(gaps.join('')).size === 1) {
    return (
      placements * gapOptions(gaps[0]) * product(gaps.map((gap) => gap.length))
    )
  }

  return placements * product(gaps.map((gap) => gapVariations(gap)))
}

// Picking wordCount words from a list of listSize words, repeats allowed.
// Each order is also a pick of the looser ones, so it never costs more.
const unorderedPicks = ({ listSize, wordCount }: WordSequenceMatch) =>
  listSize ** wordCount

// the words in list order with gaps, up or down the list
const sortedPicks = (match: WordSequenceMatch) =>
  Math.min(
    utils.nCk(match.listSize + match.wordCount - 1, match.wordCount) *
      (match.ascending ? 1 : 2),
    unorderedPicks(match),
  )

// a run of neighbours: where it starts, how long it is and which way it goes
const consecutivePicks = (match: WordSequenceMatch) =>
  Math.min(
    match.listSize * match.wordCount * (match.ascending ? 1 : 2),
    sortedPicks(match),
  )

const picks = (match: WordSequenceMatch) => {
  switch (match.order) {
    case 'consecutive':
      return consecutivePicks(match)
    case 'sorted':
      return sortedPicks(match)
    case 'unordered':
      return unorderedPicks(match)
    default: {
      const exhaustive: never = match.order
      return exhaustive
    }
  }
}

// custom matchers registered as wordSequence may not provide the order and
// list size, their words are only charged for their orderings
const hasList = (
  match: MatchExtended | MatchEstimated,
): match is WordSequenceMatch =>
  typeof match.order === 'string' && typeof match.listSize === 'number'

const orderings = (wordCount: number) =>
  utils.factorial(wordCount) * 2 ** (wordCount - 2)

export default (match: MatchExtended | MatchEstimated): number => {
  if (match.pattern !== 'wordSequence') {
    return 0
  }

  const guesses = hasList(match) ? picks(match) : orderings(match.wordCount)
  return guesses * separatorVariations(match.separators)
}
