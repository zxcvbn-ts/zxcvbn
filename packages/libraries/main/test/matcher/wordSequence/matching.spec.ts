import MatchWordSequence from '../../../src/matcher/wordSequence/matching'
import Matching from '../../../src/Matching'
import Options from '../../../src/Options'
import { DictionaryMatch, WordSequenceOrder } from '../../../src/types'
import scoring from '../../../src/matcher/wordSequence/scoring'
import { readWords } from '../../../src/matcher/wordSequence/candidates'

const options = new Options()
const matcher = new MatchWordSequence(options)

const baseMatch = (overrides: Partial<DictionaryMatch>): DictionaryMatch => ({
  pattern: 'dictionary',
  i: 0,
  j: 5,
  token: 'sample',
  matchedWord: 'sample',
  rank: 1,
  dictionaryName: 'commonWords',
  reversed: false,
  l33t: false,
  ...overrides,
})

const groupWords = (matches: DictionaryMatch[]): DictionaryMatch[] =>
  [...(matcher as any).groupWords(matches).values()].flat()

describe('MatchWordSequence', () => {
  it('should return no sequences when matches is omitted', () => {
    expect(matcher.match({ password: 'password' } as any)).toEqual([])
  })

  it('should emit one candidate per span of a straight chain', () => {
    const words = Array.from(
      { length: 24 },
      (_, index) => `x${String.fromCharCode(97 + index)}`,
    )
    const password = words.join(' ')
    const matches = words.map((word, index) =>
      baseMatch({
        i: index * 3,
        j: index * 3 + 1,
        token: word,
        matchedWord: word,
        rank: index + 1,
        dictionaryName: 'cardinalNumbers-test',
      }),
    )

    const sequences = matcher.match({
      password,
      matches,
      omniMatch: new Matching(options),
    })

    expect(sequences).toHaveLength((words.length * (words.length - 1)) / 2)
    // words are only read for the matches that are used
    sequences.forEach(readWords)
    expect(sequences).toContainEqual(expect.objectContaining({ words }))
  })

  describe('groupWords tie-breaking', () => {
    it('should keep both matches, the shorter first, when start indexes tie', () => {
      const shorter = baseMatch({ j: 2 })
      const longer = baseMatch({ j: 5 })

      expect(groupWords([longer, shorter])).toEqual([shorter, longer])
      expect(groupWords([shorter, longer])).toEqual([shorter, longer])
    })

    it('should keep overlapping matches with different starts', () => {
      const first = baseMatch({ i: 0, j: 5 })
      const second = baseMatch({ i: 3, j: 7 })

      expect(groupWords([second, first])).toEqual([first, second])
    })

    it('should prefer a forward match over a reversed one when start/end tie', () => {
      const forward = baseMatch({ reversed: false })
      const reversed = baseMatch({ reversed: true })

      expect(groupWords([forward, reversed])).toEqual([forward])
      expect(groupWords([reversed, forward])).toEqual([forward])
    })

    it('should prefer a non-l33t match over an l33t one when start/end/reversed tie', () => {
      const plain = baseMatch({ l33t: false })
      const l33t = baseMatch({ l33t: true })

      expect(groupWords([plain, l33t])).toEqual([plain])
      expect(groupWords([l33t, plain])).toEqual([plain])
    })

    it('should prefer the better rank when start/end/reversed/l33t all tie', () => {
      const betterRank = baseMatch({ rank: 1 })
      const worseRank = baseMatch({ rank: 9 })

      expect(groupWords([worseRank, betterRank])).toEqual([betterRank])
    })
  })

  describe('gaps between words', () => {
    // whether the two words form a sequence
    const formsSequence = (
      first: DictionaryMatch,
      second: DictionaryMatch,
      password: string,
    ): boolean =>
      matcher.match({
        password,
        matches: [
          {
            ...first,
            dictionaryName: 'cardinalNumbers-test',
            matchedWord: 'one',
          },
          {
            ...second,
            dictionaryName: 'cardinalNumbers-test',
            matchedWord: 'two',
          },
        ],
        omniMatch: new Matching(options),
      }).length > 0

    it('accepts simple concatenation with no separator', () => {
      const first = baseMatch({ i: 0, j: 2, token: 'one' })
      const second = baseMatch({ i: 3, j: 5, token: 'two' })
      expect(formsSequence(first, second, 'onetwo')).toBe(true)
    })

    it('accepts a valid separator character', () => {
      const first = baseMatch({ i: 0, j: 2, token: 'one' })
      const second = baseMatch({ i: 4, j: 6, token: 'two' })
      expect(formsSequence(first, second, 'one_two')).toBe(true)
    })

    it('accepts a run of separator characters', () => {
      const first = baseMatch({ i: 0, j: 2, token: 'one' })
      const second = baseMatch({ i: 5, j: 7, token: 'two' })
      expect(formsSequence(first, second, 'one..two')).toBe(true)
      expect(formsSequence(first, second, 'one._two')).toBe(true)
    })

    it('rejects a run containing a non separator character', () => {
      const first = baseMatch({ i: 0, j: 2, token: 'one' })
      const second = baseMatch({ i: 5, j: 7, token: 'two' })
      expect(formsSequence(first, second, 'one.9two')).toBe(false)
    })

    it('rejects an invalid separator character', () => {
      const first = baseMatch({ i: 0, j: 2, token: 'one' })
      const second = baseMatch({ i: 4, j: 6, token: 'two' })
      expect(formsSequence(first, second, 'one9two')).toBe(false)
    })

    it('accepts camelCase (single uppercase letter, no separator)', () => {
      // gap of exactly one char ('X') between matches, so this only passes
      // as an uppercase letter gap, not as plain concatenation
      const first = baseMatch({ i: 0, j: 2, token: 'one' })
      const second = baseMatch({ i: 4, j: 6, token: 'two' })
      expect(formsSequence(first, second, 'oneXtwo')).toBe(true)
    })

    it('rejects a single lowercase letter gap (not camelCase, not a separator)', () => {
      const first = baseMatch({ i: 0, j: 2, token: 'one' })
      const second = baseMatch({ i: 4, j: 6, token: 'two' })
      expect(formsSequence(first, second, 'onextwo')).toBe(false)
    })
  })
})

const dictionaryName = 'cardinalNumbers-test'

// every reading of the password with the words of the dictionary
const findWords = (password: string, dictionary: string[]) => {
  const lower = password.toLowerCase()
  return Array.from({ length: password.length }, (_, i) =>
    dictionary.flatMap((word, rank) =>
      lower.startsWith(word, i)
        ? [
            baseMatch({
              i,
              j: i + word.length - 1,
              matchedWord: word,
              token: password.slice(i, i + word.length),
              dictionaryName,
              rank: rank + 1,
            }),
          ]
        : [],
    ),
  ).flat()
}

const chainGuesses = (
  password: string,
  chain: DictionaryMatch[],
  separators: string[],
) => {
  const steps = chain
    .slice(1)
    .map((word, index) => word.rank - chain[index].rank)
  const ascending = steps.every((step) => step >= 0)
  const descending = steps.every((step) => step <= 0)
  const consecutive =
    steps.every((step) => step === 1) || steps.every((step) => step === -1)
  let order: WordSequenceOrder = 'unordered'
  if (consecutive) order = 'consecutive'
  else if (ascending || descending) order = 'sorted'
  const words = chain.map((word) => word.matchedWord)
  return scoring({
    pattern: 'wordSequence',
    i: chain[0].i,
    j: chain[chain.length - 1].j,
    token: password.slice(chain[0].i, chain[chain.length - 1].j + 1),
    dictionaryName,
    words,
    separators,
    wordCount: words.length,
    ascending,
    order,
    listSize: Math.max(...chain.map((word) => word.rank)),
  })
}

// the cheapest sequence of each span, by trying every chain of words
const exhaustiveGuesses = (password: string, matches: DictionaryMatch[]) => {
  const expected = new Map<string, number>()
  const enumerate = (chain: DictionaryMatch[], separators: string[]) => {
    const last = chain[chain.length - 1]
    if (new Set(chain.map((word) => word.matchedWord)).size > 1) {
      const key = `${chain[0].i}:${last.j}`
      const guesses = chainGuesses(password, chain, separators)
      expected.set(key, Math.min(guesses, expected.get(key) ?? Infinity))
    }
    for (const next of matches) {
      const gap = password.slice(last.j + 1, next.i)
      if (next.i > last.j && (/^[ ._-]*$/.test(gap) || /^[A-Z]$/.test(gap))) {
        enumerate([...chain, next], [...separators, gap])
      }
    }
  }
  matches.forEach((word) => {
    enumerate([word], [])
  })
  return expected
}

const expectExhaustive = (password: string, dictionary: string[]) => {
  const matches = findWords(password, dictionary)
  const expected = exhaustiveGuesses(password, matches)
  const sequences = matcher.match({
    password,
    matches,
    omniMatch: new Matching(options),
  })
  expect(sequences).toHaveLength(expected.size)
  // the price the matcher gave each match, and the one from its order, list
  // size and separators once its words are read
  const priced = sequences.map((match) => scoring(match))
  sequences.forEach(readWords)
  expect(sequences.map((match) => scoring(match))).toEqual(priced)
  expect(
    new Map(
      sequences.map((match, index) => [`${match.i}:${match.j}`, priced[index]]),
    ),
  ).toEqual(expected)
}

describe('word graph scoring', () => {
  it.each(['ab..cd_efXgh', 'ab..cd..ef..gh', 'ababab'])(
    'agrees with exhaustive enumeration for %s',
    (password) => {
      expectExhaustive(password, [
        'a',
        'cd',
        'ab',
        'b',
        'ef',
        'gh',
        'ab..cd',
        'cd_ef',
        'efxgh',
        'ba',
      ])
    },
  )

  // Two readings that tie where they meet, until a later gap of the same
  // character charges their earlier gaps again
  it.each<[string, string, string[]]>([
    // "k|..|s|..|tu|w" has one gap more than "k|..|s..t|u|w"
    [
      'the reading with fewer gaps',
      'k..s..tuw...v',
      ['w', 's', 'tu', 's..t', 'u', 'v', 'k'],
    ],
    // "k.|..|s" repeats '..', "k..|.|s" mixes run lengths of '.'
    [
      'the reading with other gaps',
      'k...s..tuw...v',
      ['w', 't', 'u', 'k.', 'k..', 'v', 's'],
    ],
  ])('keeps %s for later', (_, password, dictionary) => {
    expectExhaustive(password, dictionary)
  })

  // Words that hold separators reach the same word with different numbers of
  // words and gaps, which is where the matcher drops sequences that can't win.
  it('agrees with exhaustive enumeration for random passwords', () => {
    const dictionaries = [
      ['a', 'ab', 'b', 'ba', 'c', 'bc', 'abc', 'cab', 'a b', 'b c'],
      ['p', 'q', 'p q', 'q p', 'p q p', 'p.q', 'q..p', 'pq', 'p_q'],
      ['m', 'n', 'm n', 'n m', 'm-n', 'mn', 'nm', 'm n m', 'n m n'],
    ]
    const gaps = ['', '', ' ', ' ', '.', '..', '_', '._', '-', 'Q', '!']
    // a fixed seed, so a failure can be reproduced
    let seed = 42
    const random = (length: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return Math.floor((seed / 2147483648) * length)
    }
    for (let check = 0; check < 300; check += 1) {
      const dictionary = dictionaries[random(dictionaries.length)]
      const words = Array.from(
        { length: 2 + random(6) },
        () => dictionary[random(dictionary.length)],
      )
      const password = words
        .map((word, index) => (index ? gaps[random(gaps.length)] : '') + word)
        .join('')
      expectExhaustive(password, dictionary)
    }
  })
})
