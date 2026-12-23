import { MatchExtended } from '../../types'

// a word of a built-in sequence, linked back to the one before it
export interface SequenceLink {
  word: { matchedWord: string }
  previous?: SequenceLink
  // the gap before `word`
  gap: string
  wordCount: number
}

// What the matcher knows about a candidate it made. A password can have
// thousands of them and scoring only needs their two prices, so their words
// and separators are read from the path only for the matches that are used.
export interface Candidate {
  baseGuesses: number
  separatorVariations: number
  path: SequenceLink
}

// Kept on the match under a symbol only the built-in matcher has, so a custom
// match is always priced from its public fields. JSON leaves it out. Not a
// WeakMap: a check can make thousands of candidates, and those cost far more.
export const CANDIDATE = Symbol('wordSequence candidate')

export interface WithCandidate {
  [CANDIDATE]?: Candidate
}

// what a candidate's words and separators are until they are read
export const UNREAD: string[] = []

export const getCandidate = (match: object) =>
  (match as WithCandidate)[CANDIDATE]

// the words and separators of a sequence, from its last word back
const readPath = (path: SequenceLink) => {
  const words = new Array<string>(path.wordCount)
  // one entry per gap, so scoring can tell which words are separated
  const separators = new Array<string>(path.wordCount - 1)
  let current = path
  for (let index = path.wordCount - 1; index > 0; index -= 1) {
    words[index] = current.word.matchedWord
    separators[index - 1] = current.gap
    current = current.previous!
  }
  words[0] = current.word.matchedWord
  return { words, separators }
}

// Fills in the words and separators of a built-in candidate. Matching does it
// for the matches it hands out, scoring for the ones it picks. The price goes:
// it was only needed until now, and the public fields give the same one, while
// a copy that kept it would ignore any change to them.
export const readWords = (match: MatchExtended) => {
  if (match.pattern !== 'wordSequence' || match.words !== UNREAD) return
  const candidate = getCandidate(match)
  if (!candidate) return
  const { words, separators } = readPath(candidate.path)
  match.words = words
  match.separators = separators
  Reflect.deleteProperty(match, CANDIDATE)
}
