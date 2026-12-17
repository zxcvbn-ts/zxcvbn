import { MatchExtended, MatchEstimated, WordSequenceMatch } from '../../types'
import utils from '../../scoring/utils'
import {
  WORD_SEQUENCE_LETTER_GAP_OPTIONS,
  WORD_SEQUENCE_SEPARATOR_CHARS,
} from '../../data/const'
import { getCandidate } from './candidates'

// a gap is made of separators or, for camelCase, a single uppercase letter
export interface Gap {
  text: string
  // set when the gap repeats one character, like '..'
  character?: string
  guesses: number
}

// The separators of a sequence so far, folded one gap at a time so the matcher
// can price a sequence while it extends it. Scoring a whole match folds its
// separators the same way, so both always agree.
export interface GapState {
  // the gaps that hold a separator
  count: number
  // set while every gap so far is the same text
  identical?: Gap
  // set while every gap so far repeats this one character
  character?: string
  // the run lengths multiplied, while they share one character. Otherwise the
  // guesses of all gaps so far, multiplied.
  factor: number
}

export const emptyGaps: GapState = { count: 0, factor: 1 }

const gapOptions = (gap: string) =>
  WORD_SEQUENCE_SEPARATOR_CHARS.has(gap[0])
    ? WORD_SEQUENCE_SEPARATOR_CHARS.size
    : WORD_SEQUENCE_LETTER_GAP_OPTIONS

// picking the gap character, plus how often it is repeated.
// a mixed run like '._' is charged per character
export const describeGap = (text: string): Gap | undefined => {
  if (!text) return undefined
  // runs for every gap of every candidate, so no Set. By code point, a custom
  // matcher's separator can be an emoji.
  let character: string | undefined
  for (const char of text) {
    character ??= char
    if (char !== character) {
      character = undefined
      break
    }
  }
  const options = gapOptions(text)
  return {
    text,
    character,
    guesses: character ? options * text.length : options ** text.length,
  }
}

// the shared character of all gaps so far, if there is one
const sharedCharacter = ({ identical, character }: GapState) =>
  identical ? identical.character : character

// the guesses of the gaps so far if each one is charged on its own
const separateGuesses = (state: GapState) => {
  if (state.identical) return state.identical.guesses ** state.count
  const character = sharedCharacter(state)
  return character
    ? state.factor * gapOptions(character) ** state.count
    : state.factor
}

export const addGap = (state: GapState, gap: Gap | undefined): GapState => {
  if (!gap) return state
  const count = state.count + 1
  // the same separator between every word only has to be guessed once
  if (state.count === 0 || state.identical?.text === gap.text) {
    return { count, identical: gap, factor: 1 }
  }
  // so does a single character, only its run lengths are charged per gap
  const character = sharedCharacter(state)
  if (character && character === gap.character) {
    const lengths = state.identical
      ? state.identical.text.length ** state.count
      : state.factor
    return { count, character, factor: lengths * gap.text.length }
  }
  return { count, factor: separateGuesses(state) * gap.guesses }
}

// Whether two gap states are charged the same way. The matcher only compares
// the gap states of two sequences when this holds: then the one with no more
// gaps and no larger factor never costs more, now or after the same gaps are
// added to both. Keep that true when changing addGap or separatorVariations.
export const sameGapMode = (a: GapState, b: GapState) =>
  (a.count === 0) === (b.count === 0) &&
  a.identical?.text === b.identical?.text &&
  a.character === b.character

// the gaps that hold a separator, picked once
const gapGuesses = (gaps: GapState) => {
  if (gaps.identical) return gaps.identical.guesses
  const character = sharedCharacter(gaps)
  return character ? gapOptions(character) * gaps.factor : gaps.factor
}

export const separatorVariations = (gaps: GapState, totalGaps: number) => {
  if (gaps.count === 0) return 1
  // when only some words are separated, each gap may or may not hold a separator
  const placements = gaps.count === totalGaps ? 1 : 2 ** totalGaps
  return placements * gapGuesses(gaps)
}

type WordPicks = Pick<WordSequenceMatch, 'listSize' | 'wordCount' | 'ascending'>

// Picking wordCount words from a list of listSize words, repeats allowed.
// Each order is also a pick of the looser ones, so it never costs more.
// None of them costs less for more words, the matcher relies on that.
const unorderedPicks = ({ listSize, wordCount }: WordPicks) =>
  listSize ** wordCount

// the words in list order with gaps, up or down the list
const sortedPicks = (match: WordPicks) =>
  Math.min(
    utils.nCk(match.listSize + match.wordCount - 1, match.wordCount) *
      (match.ascending ? 1 : 2),
    unorderedPicks(match),
  )

// a run of neighbours: where it starts, how long it is and which way it goes
const consecutivePicks = (match: WordPicks) =>
  Math.min(
    match.listSize * match.wordCount * (match.ascending ? 1 : 2),
    sortedPicks(match),
  )

export const picks = (match: WordPicks, order: WordSequenceMatch['order']) => {
  switch (order) {
    case 'consecutive':
      return consecutivePicks(match)
    case 'sorted':
      return sortedPicks(match)
    case 'unordered':
      return unorderedPicks(match)
    default: {
      const exhaustive: never = order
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

const separatorGuesses = (match: MatchExtended | MatchEstimated) => {
  // custom matchers registered as wordSequence may not provide separators
  const separators: string[] = match.separators ?? []
  const gaps = separators.reduce(
    (state, gap) => addGap(state, describeGap(gap)),
    emptyGaps,
  )
  return separatorVariations(gaps, separators.length)
}

export default (match: MatchExtended | MatchEstimated): number => {
  if (match.pattern !== 'wordSequence') {
    return 0
  }
  // the built-in matcher priced its own candidates while it built them
  const candidate = getCandidate(match)
  if (candidate) return candidate.baseGuesses * candidate.separatorVariations

  const wordGuesses = hasList(match)
    ? picks(match, match.order)
    : orderings(match.wordCount)
  return wordGuesses * separatorGuesses(match)
}
