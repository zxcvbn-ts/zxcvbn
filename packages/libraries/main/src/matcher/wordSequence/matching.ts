import {
  MatchOptions,
  WordSequenceMatch,
  DictionaryMatch,
  MatcherBaseClass,
  L33tMatch,
  WordSequenceOrder,
  UserInputsOptions,
} from '../../types'
import { WORD_SEQUENCE_SEPARATOR_CHARS } from '../../data/const'
import {
  addGap,
  describeGap,
  emptyGaps,
  Gap,
  GapState,
  sameGapMode,
  picks,
  separatorVariations,
} from './scoring'
import { CANDIDATE, UNREAD, WithCandidate } from './candidates'

/*
 *-------------------------------------------------------------------------------
 * word sequences (oneTwoThree, fourFiveSix) ------------------------------
 *-------------------------------------------------------------------------------
 */
// One reading of a span of the password in one list, like november as a month
type Word = DictionaryMatch | L33tMatch

// a word that can follow another one, and the gap before it
interface Edge {
  next: number
  gap?: Gap
}

// A sequence that ends with `word`, linked back to its first word. It keeps
// everything its guesses depend on, so a sequence is priced as it extends.
interface Path {
  word: Word
  previous?: Path
  // the gap before `word`
  gap: string
  gaps: GapState
  wordCount: number
  listSize: number
  ascending: boolean
  descending: boolean
  consecutive: boolean
  // every word is the same one
  repeated: boolean
}

interface Candidate {
  path: Path
  wordGuesses: number
  gapGuesses: number
  guesses: number
}

// the cheapest sequence for each start, then for each end
type Candidates = Map<number, Map<number, Candidate>>

// the sequences that reach one word, in groups of the same history
type Bucket = Path[][]

interface WordGraph {
  words: Word[]
  edges: Edge[][]
  listSize: number
}

// For a word ending just before i, the next word may start anywhere from i
// through limits[i]. That covers simple concatenation (and camelCase, whose
// uppercase letter starts the next word), snake_case, kebab-case or a run of
// separators like '..', and one uppercase letter between two words. Longer
// runs are not free: scoring charges for them.
const gapLimits = (password: string) => {
  const limits = new Int32Array(password.length + 1)
  let separatorEnd = password.length
  limits[password.length] = separatorEnd
  for (let i = password.length - 1; i >= 0; i -= 1) {
    const char = password[i]
    if (WORD_SEQUENCE_SEPARATOR_CHARS.has(char)) {
      limits[i] = separatorEnd
    } else {
      separatorEnd = i
      const uppercase =
        char === char.toUpperCase() && char !== char.toLowerCase()
      limits[i] = uppercase ? i + 1 : i
    }
  }
  return limits
}

const firstAtOrAfter = (words: Word[], start: number) => {
  let lo = 0
  let hi = words.length
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (words[mid].i < start) lo = mid + 1
    else hi = mid
  }
  return lo
}

// The words that can follow each word. They only depend on where it ends.
const buildEdges = (words: Word[], password: string, limits: Int32Array) => {
  const byEnd = new Map<number, Edge[]>()
  return words.map(({ j }) => {
    const existing = byEnd.get(j)
    if (existing) return existing
    const edges: Edge[] = []
    const start = j + 1
    for (
      let next = firstAtOrAfter(words, start);
      next < words.length && words[next].i <= limits[start];
      next += 1
    ) {
      const nextStart = words[next].i
      const previousEdge = edges[edges.length - 1]
      const gap =
        previousEdge && words[previousEdge.next].i === nextStart
          ? previousEdge.gap
          : describeGap(password.slice(start, nextStart))
      edges.push({ next, gap })
    }
    byEnd.set(j, edges)
    return edges
  })
}

const startPath = (word: Word, listSize: number): Path => ({
  word,
  gap: '',
  gaps: emptyGaps,
  wordCount: 1,
  listSize: Math.max(listSize, word.rank),
  ascending: true,
  descending: true,
  consecutive: true,
  repeated: true,
})

// How the words follow their list, by rank, once `word` is added
const rankOrder = (path: Path, word: Word) => {
  const step = word.rank - path.word.rank
  const ascending = path.ascending && step >= 0
  const descending = path.descending && step <= 0
  const consecutive =
    path.consecutive && Math.abs(step) === 1 && (ascending || descending)
  return { ascending, descending, consecutive }
}

const appendWord = (path: Path, word: Word, gap?: Gap): Path => ({
  word,
  previous: path,
  gap: gap ? gap.text : '',
  gaps: addGap(path.gaps, gap),
  wordCount: path.wordCount + 1,
  listSize: Math.max(path.listSize, word.rank),
  ...rankOrder(path, word),
  repeated: path.repeated && word.matchedWord === path.word.matchedWord,
})

const orderOf = (path: Path): WordSequenceOrder => {
  if (path.consecutive) return 'consecutive'
  return path.ascending || path.descending ? 'sorted' : 'unordered'
}

// Two sequences with the same first offset and last word, that will be
// extended by the same words and gaps. With the same history, the one with no
// more words, no more gaps and no larger gap factor never costs more, now or
// later: word picks never cost less for more words (scoring.ts), the gaps
// follow sameGapMode, and whether some gap is empty decides if every gap
// placement is charged.
const sameHistory = (a: Path, b: Path) =>
  a.listSize === b.listSize &&
  a.ascending === b.ascending &&
  a.descending === b.descending &&
  a.consecutive === b.consecutive &&
  a.repeated === b.repeated &&
  a.gaps.count < a.wordCount - 1 === b.gaps.count < b.wordCount - 1 &&
  sameGapMode(a.gaps, b.gaps)

const dominates = (a: Path, b: Path) =>
  a.wordCount <= b.wordCount &&
  a.gaps.count <= b.gaps.count &&
  a.gaps.factor <= b.gaps.factor

// keeps the sequences no other one with the same history beats
const keepPath = (bucket: Bucket, path: Path) => {
  const kept = bucket.find((group) => sameHistory(group[0], path))
  if (!kept) {
    bucket.push([path])
    return
  }
  if (kept.some((other) => dominates(other, path))) return
  let length = 0
  for (const other of kept) {
    if (!dominates(path, other)) kept[length++] = other
  }
  kept.length = length
  kept.push(path)
}

const keepCandidate = (ends: Map<number, Candidate>, path: Path) => {
  // One word over and over is a repeat, the repeat matcher scores it by the
  // word and how often it's repeated.
  if (path.wordCount < 2 || path.repeated) return
  const wordGuesses = picks(path, orderOf(path))
  const gapGuesses = separatorVariations(path.gaps, path.wordCount - 1)
  const guesses = wordGuesses * gapGuesses
  const previous = ends.get(path.word.j)
  if (!previous || guesses < previous.guesses) {
    ends.set(path.word.j, { path, wordGuesses, gapGuesses, guesses })
  }
}

// Every sequence that starts at the first offset, in one list. The words are
// sorted by where they start, so every edge leads to a later word and each
// word is done once all sequences that reach it are known.
// the words at the first offset, each the start of a sequence
const startBuckets = (
  { words, listSize }: WordGraph,
  { first, afterFirst }: { first: number; afterFirst: number },
) =>
  words
    .slice(first, afterFirst)
    .map((word): Bucket => [[startPath(word, listSize)]])

const collectFrom = (
  graph: WordGraph,
  starts: { first: number; afterFirst: number },
  ends: Map<number, Candidate>,
) => {
  const { words, edges } = graph
  const { first } = starts
  const buckets = startBuckets(graph, starts)
  for (let offset = 0; offset < buckets.length; offset += 1) {
    const bucket = buckets[offset]
    if (!bucket) continue
    for (const paths of bucket) {
      for (const path of paths) {
        keepCandidate(ends, path)
        for (const { next, gap } of edges[first + offset]) {
          const target = next - first
          buckets[target] ??= []
          keepPath(buckets[target], appendWord(path, words[next], gap))
        }
      }
    }
  }
}

const toMatch = (
  i: number,
  { path, wordGuesses, gapGuesses }: Candidate,
  password: string,
): WordSequenceMatch => {
  const { word, wordCount, ascending, listSize } = path
  const match: WordSequenceMatch & WithCandidate = {
    pattern: 'wordSequence',
    i,
    j: word.j,
    token: password.slice(i, word.j + 1),
    // read from the path once the match is used, see candidates.ts
    words: UNREAD,
    separators: UNREAD,
    wordCount,
    // rank, words and dictionaryName all come from the list that makes the
    // sequence the cheapest to guess
    dictionaryName: word.dictionaryName,
    ascending,
    order: orderOf(path),
    // never below a rank in the sequence
    listSize,
    [CANDIDATE]: {
      baseGuesses: wordGuesses,
      separatorVariations: gapGuesses,
      path,
    },
  }
  return match
}

class MatchWordSequence extends MatcherBaseClass {
  match({
    password,
    matches = [],
    userInputsOptions,
  }: MatchOptions): WordSequenceMatch[] {
    const dictionaryMatches = matches.filter(
      (match): match is Word =>
        match.pattern === 'dictionary' &&
        this.options.isWordSequence(match.dictionaryName),
    )
    if (dictionaryMatches.length < 2) return []

    // Find sequences of words of one list. A word from another list isn't
    // part of the sequence, such words are scored as separate dictionary
    // words. The sequences are added as additional candidates alongside the
    // dictionary/l33t matches they're built from - Scoring's DP picks
    // whichever is cheaper, so the component matches must stay in `matches`
    // rather than being removed here. For the same reason every span gets a
    // candidate, its cheapest sequence: a sequence that ends early can be
    // cheaper with the rest matched otherwise.
    const limits = gapLimits(password)
    const candidates: Candidates = new Map()
    for (const [name, words] of this.groupWords(dictionaryMatches)) {
      if (words.length < 2) continue
      const graph: WordGraph = {
        words,
        edges: buildEdges(words, password, limits),
        listSize: this.getListSize(name, userInputsOptions),
      }
      this.collectCandidates(graph, candidates)
    }
    return Array.from(candidates, ([i, ends]) =>
      Array.from(ends.values(), (candidate) => toMatch(i, candidate, password)),
    ).flat()
  }

  // the user inputs are a list of their own for each check
  private getListSize(name: string, userInputsOptions?: UserInputsOptions) {
    return Math.max(
      this.options.wordIndex.getListSize(name) ?? 0,
      userInputsOptions?.wordIndex?.getListSize(name) ?? 0,
    )
  }

  // The words of each list, sorted by start index, then by end index.
  // Overlapping spans are separate words, like "nine" and "nineteen". Of the
  // readings of one span in a list only the best is kept.
  private groupWords(matches: Word[]) {
    const lists = new Map<string, Word[]>()
    matches.sort((a, b) => {
      if (a.i !== b.i) return a.i - b.i
      if (a.j !== b.j) return a.j - b.j

      // prefer forward over reversed
      if (a.reversed !== b.reversed) return a.reversed ? 1 : -1

      // prefer non-l33t
      if (a.l33t !== b.l33t) return a.l33t ? 1 : -1

      // prefer better rank
      return a.rank - b.rank
    })
    for (const word of matches) {
      const words = lists.get(word.dictionaryName) ?? []
      const last = words[words.length - 1]
      if (last?.i === word.i && last.j === word.j) continue
      words.push(word)
      lists.set(word.dictionaryName, words)
    }
    return lists
  }

  // The cheapest sequence of each span, also over all lists
  private collectCandidates(graph: WordGraph, candidates: Candidates) {
    const { words, edges } = graph
    let first = 0
    while (first < words.length) {
      const { i } = words[first]
      let afterFirst = first + 1
      let hasNext = edges[first].length > 0
      while (words[afterFirst]?.i === i) {
        hasNext ||= edges[afterFirst].length > 0
        afterFirst += 1
      }
      if (hasNext) {
        const ends = candidates.get(i) ?? new Map<number, Candidate>()
        collectFrom(graph, { first, afterFirst }, ends)
        candidates.set(i, ends)
      }
      first = afterFirst
    }
  }
}

export default MatchWordSequence
