import {
  MatchOptions,
  WordSequenceMatch,
  DictionaryMatch,
  MatcherBaseClass,
  L33tMatch,
  WordSequenceOrder,
} from '../../types.ts'
import { WORD_SEQUENCE_SEPARATOR_CHARS } from '../../data/const.ts'
import scoring from './scoring.ts'

// a gap of only separators. '' (plain concatenation) counts too, since there
// is no character to reject
const isSeparatorRun = (text: string) => {
  for (const char of text) {
    if (!WORD_SEQUENCE_SEPARATOR_CHARS.has(char)) {
      return false
    }
  }
  return true
}

/*
 *-------------------------------------------------------------------------------
 * word sequences (oneTwoThree, fourFiveSix) ------------------------------
 *-------------------------------------------------------------------------------
 */
// All readings of one word: matches of the same span, like november as a
// month and as a military word, or a user input 0ne and the l33t one. The best
// reading comes first.
type Word = (DictionaryMatch | L33tMatch)[]

// For each list that holds every word of a sequence, the reading of each word
// in that list
type SequenceLists = Map<string, Word>

// what every sequence in a password is built with
interface SequenceContext {
  password: string
  // the number of words in a list
  getListSize: (name: string) => number
}

class MatchWordSequence extends MatcherBaseClass {
  match(matchOptions: MatchOptions): WordSequenceMatch[] {
    const { password, matches = [], userInputsOptions } = matchOptions

    const dictionaryMatches = matches.filter(
      (match): match is DictionaryMatch | L33tMatch =>
        match.pattern === 'dictionary' &&
        this.options.isWordSequence(match.dictionaryName),
    )

    const words = this.groupWords(dictionaryMatches)
    // the user inputs are a list of their own for each check
    const getListSize = (name: string) =>
      Math.max(
        this.options.wordIndex.getListSize(name) ?? 0,
        userInputsOptions?.wordIndex?.getListSize(name) ?? 0,
      )

    // Find sequences of consecutive words. These are added as additional
    // candidates alongside the dictionary/l33t matches they're built from -
    // Scoring's DP picks whichever is cheaper, so the component matches must
    // stay in `matches` rather than being removed here.
    return this.findWordSequences(words, { password, getListSize })
  }

  private groupWords(matches: (L33tMatch | DictionaryMatch)[]) {
    // sort by start index, then by end index
    return (
      matches
        .sort((a, b) => {
          if (a.i !== b.i) return a.i - b.i
          if (a.j !== b.j) return a.j - b.j

          // prefer forward over reversed
          if (a.reversed !== b.reversed) return a.reversed ? 1 : -1

          // prefer non-l33t
          if (a.l33t !== b.l33t) return a.l33t ? 1 : -1

          // prefer better rank
          return a.rank - b.rank
        })
        // Keep only non-overlapping words, favoring earlier ones
        .reduce<Word[]>((acc, match) => {
          const last = acc[acc.length - 1]
          if (!last || match.i > last[0].j) {
            acc.push([match])
          } else if (match.i === last[0].i && match.j === last[0].j) {
            last.push(match)
          }
          return acc
        }, [])
    )
  }

  private findWordSequences(
    words: Word[],
    context: SequenceContext,
  ): WordSequenceMatch[] {
    const sequences: WordSequenceMatch[] = []

    // Find all possible sequences
    for (let startIdx = 0; startIdx < words.length; startIdx += 1) {
      const sequencesFromStart = this.findSequencesFromStart(
        words,
        startIdx,
        context,
      )
      // One word over and over is a repeat, the repeat matcher scores it by
      // the word and how often it's repeated.
      sequences.push(
        ...sequencesFromStart.filter((match) => new Set(match.words).size > 1),
      )
    }

    return sequences
  }

  private findSequencesFromStart(
    words: Word[],
    startIdx: number,
    context: SequenceContext,
  ): WordSequenceMatch[] {
    const sequences: WordSequenceMatch[] = []

    // Start with single word sequence
    let lists = this.extendLists(new Map(), words[startIdx])

    // Sequences starting later are covered by the caller's loop over startIdx
    for (let nextIdx = startIdx + 1; nextIdx < words.length; nextIdx += 1) {
      // words always comes from groupWords, which already guarantees each
      // entry starts after the previous one ends, so a non-extending word is
      // always a gap, never an overlap to skip.
      const gap = context.password.slice(
        words[nextIdx - 1][0].j + 1,
        words[nextIdx][0].i,
      )

      // A word from another list isn't part of the sequence, such words are
      // scored as separate dictionary words.
      const nextLists: SequenceLists = this.isValidGap(gap)
        ? this.extendLists(lists, words[nextIdx])
        : new Map()
      if (nextLists.size === 0) {
        break
      }

      // A separator run can make the longer sequence more expensive than
      // stopping here and matching the run separately (e.g. as a repeat), so
      // keep the sequence so far as a candidate before extending over it.
      if (nextIdx - startIdx > 1 && gap.length > 1) {
        sequences.push(this.createCheapestMatch(lists, context))
      }

      lists = nextLists
    }

    // every list holds the same number of words
    if ([...lists.values()][0].length > 1) {
      sequences.push(this.createCheapestMatch(lists, context))
    }

    return sequences
  }

  // Keeps the lists that also hold the next word, with its reading there. An
  // empty sequence takes every list of the word.
  private extendLists(lists: SequenceLists, word: Word): SequenceLists {
    const extended: SequenceLists = new Map()
    word.forEach((reading) => {
      const name = reading.dictionaryName
      // the first reading in a list is the best one
      if (extended.has(name)) {
        return
      }
      if (lists.size === 0) {
        extended.set(name, [reading])
        return
      }
      const readings = lists.get(name)
      if (readings) {
        extended.set(name, [...readings, reading])
      }
    })
    return extended
  }

  // the text between two words
  private isValidGap(textBetween: string): boolean {
    // For snake_case, kebab-case, simple concatenation or a run of separators
    // like '..'. Longer runs are not free: scoring charges for them.
    const hasValidSeparator = isSeparatorRun(textBetween)

    // For camelCase, we need to check if the next word starts with uppercase
    // and there's no separator (or just a single character that could be uppercase)
    const isCamelCase =
      textBetween.length === 1 &&
      textBetween === textBetween.toUpperCase() &&
      textBetween !== textBetween.toLowerCase()

    return hasValidSeparator || isCamelCase
  }

  // Words can share several lists. Rank, words and dictionaryName all come
  // from one of them, the one that makes the sequence the cheapest to guess.
  private createCheapestMatch(
    lists: SequenceLists,
    context: SequenceContext,
  ): WordSequenceMatch {
    return [...lists.values()]
      .map((sequence) => this.createWordSequenceMatch(sequence, context))
      .reduce((cheapest, match) =>
        scoring(match) < scoring(cheapest) ? match : cheapest,
      )
  }

  private createWordSequenceMatch(
    sequence: Word,
    { password, getListSize }: SequenceContext,
  ): WordSequenceMatch {
    const firstMatch = sequence[0]
    const lastMatch = sequence[sequence.length - 1]
    const words = sequence.map((match) => match.matchedWord)
    // one entry per gap, so scoring can tell which words are separated
    const separators = sequence
      .slice(1)
      .map((match, index) => password.slice(sequence[index].j + 1, match.i))

    return {
      pattern: 'wordSequence',
      i: firstMatch.i,
      j: lastMatch.j,
      token: password.slice(firstMatch.i, lastMatch.j + 1),
      words,
      wordCount: words.length,
      dictionaryName: firstMatch.dictionaryName,
      ascending: this.isAscending(sequence),
      order: this.getOrder(sequence),
      // never below a rank in the sequence
      listSize: Math.max(
        getListSize(firstMatch.dictionaryName),
        ...sequence.map((match) => match.rank),
      ),
      separators,
    }
  }

  // Whether the words are in the order of their list (by rank)
  private isAscending(sequence: Word) {
    return sequence.every(
      (match, i) => i === 0 || match.rank >= sequence[i - 1].rank,
    )
  }

  // How the words follow their list, by rank
  private getOrder(sequence: Word): WordSequenceOrder {
    const steps = sequence
      .slice(1)
      .map((match, index) => match.rank - sequence[index].rank)
    if (
      steps.every((step) => step === 1) ||
      steps.every((step) => step === -1)
    ) {
      return 'consecutive'
    }
    if (steps.every((step) => step >= 0) || steps.every((step) => step <= 0)) {
      return 'sorted'
    }
    return 'unordered'
  }
}

export default MatchWordSequence
