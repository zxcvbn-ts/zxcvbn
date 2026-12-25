import * as zxcvbnCommonPackage from '@zxcvbn-ts/language-common/src'
import * as zxcvbnEnPackage from '@zxcvbn-ts/language-en/src'
import { ZxcvbnFactory } from '../../src'
import {
  FindLevenshteinDistanceResult,
  LevenshteinDictionary,
  findLevenshteinEntries,
  findLevenshteinEntry,
  getLevenshteinVariations,
} from '../../src/utils/levenshtein'
import Options from '../../src/Options'
import MatchDictionary from '../../src/matcher/dictionary/matching'
import MatchL33t from '../../src/matcher/dictionary/variants/matching/l33t'
import MatchReverse from '../../src/matcher/dictionary/variants/matching/reverse'
import { DictionaryMatch } from '../../src/types'

type EntryRanks = Record<string, number>

const toDictionary = (entryRanks: EntryRanks): LevenshteinDictionary => ({
  getEntries: () => {
    const entries = Object.keys(entryRanks)
    return { entries, ranks: entries.map((entry) => entryRanks[entry]) }
  },
  getRank: (entry) =>
    Object.prototype.hasOwnProperty.call(entryRanks, entry)
      ? entryRanks[entry]
      : undefined,
})

const findInLevenshteinDictionary = (
  password: string,
  dictionary: LevenshteinDictionary,
  threshold: number,
): Partial<FindLevenshteinDistanceResult> => {
  const found = findLevenshteinEntry(
    password,
    dictionary,
    threshold,
    dictionary.getRank(password),
  )
  return found
    ? {
        levenshteinDistance: found.distance,
        levenshteinDistanceEntry: found.entry,
      }
    : {}
}

const findLevenshteinDistance = (
  password: string,
  entryRanks: EntryRanks,
  threshold: number,
) => findInLevenshteinDictionary(password, toDictionary(entryRanks), threshold)

describe('levenshtein', () => {
  const zxcvbn = new ZxcvbnFactory({
    dictionary: {
      ...zxcvbnCommonPackage.dictionary,
      ...zxcvbnEnPackage.dictionary,
    },
    graphs: zxcvbnCommonPackage.adjacencyGraphs,
    translations: zxcvbnEnPackage.translations,
    useLevenshteinDistance: true,
  })

  it('should find levensteindistance', () => {
    const result = zxcvbn.check('ishduehlduod83h4mfs8', [
      'ishduehgldueod83h4mfs8',
    ])
    expect(result.calcTime).toBeDefined()
    result.calcTime = 0
    expect(result).toEqual({
      calcTime: 0,
      crackTimes: {
        offlineFastHashingXPerSecond: {
          base: null,
          display: 'less than a second',
          seconds: 2.32e-8,
        },
        offlineSlowHashingXPerSecond: {
          base: null,
          display: 'less than a second',
          seconds: 0.0232,
        },
        onlineNoThrottlingXPerSecond: {
          base: 23,
          display: '23 seconds',
          seconds: 23.2,
        },
        onlineThrottlingXPerHour: {
          base: 2,
          display: '2 hours',
          seconds: 8352,
        },
      },
      feedback: {
        suggestions: ['Add more words that are less common.'],
        warning: 'There should not be any personal or page related data.',
      },
      guesses: 232,
      guessesLog10: 2.3654879848908994,
      password: 'ishduehlduod83h4mfs8',
      score: 0,
      sequence: [
        {
          baseGuesses: 1,
          dictionaryName: 'userInputs',
          guesses: 231,
          guessesLog10: 2.363611979892144,
          i: 0,
          j: 19,
          l33t: false,
          l33tVariations: 1,
          levenshteinDistance: 2,
          // the two letters the user input has and the password lacks can be
          // anywhere in its 22 characters: 22 choose 2
          levenshteinVariations: 231,
          levenshteinDistanceEntry: 'ishduehgldueod83h4mfs8',
          matchedWord: 'ishduehlduod83h4mfs8',
          pattern: 'dictionary',
          rank: 1,
          reversed: false,
          token: 'ishduehlduod83h4mfs8',
          uppercaseVariations: 1,
        },
      ],
    })
  })

  it('should recognize a mistyped common English word', () => {
    const result = zxcvbn.check('elephnt')
    expect(result.calcTime).toBeDefined()
    result.calcTime = 0
    expect(result).toEqual({
      calcTime: 0,
      crackTimes: {
        offlineFastHashingXPerSecond: {
          base: null,
          display: 'less than a second',
          seconds: 2.753e-7,
        },
        offlineSlowHashingXPerSecond: {
          base: null,
          display: 'less than a second',
          seconds: 0.2753,
        },
        onlineNoThrottlingXPerSecond: {
          base: 5,
          display: '5 minutes',
          seconds: 275.3,
        },
        onlineThrottlingXPerHour: {
          base: 1,
          display: '1 day',
          seconds: 99108,
        },
      },
      feedback: {
        suggestions: ['Add more words that are less common.'],
        warning: 'This is similar to a commonly used password.',
      },
      guesses: 2753,
      guessesLog10: 3.43980621139333,
      password: 'elephnt',
      score: 1,
      sequence: [
        {
          baseGuesses: 344,
          dictionaryName: 'passwords-common',
          guesses: 2752,
          guessesLog10: 3.4396484295634733,
          i: 0,
          j: 6,
          l33t: false,
          l33tVariations: 1,
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'elephant',
          // the missing letter can be any of the 8 of 'elephant'
          levenshteinVariations: 8,
          matchedWord: 'elephnt',
          pattern: 'dictionary',
          rank: 344,
          reversed: false,
          token: 'elephnt',
          uppercaseVariations: 1,
        },
      ],
    })
  })

  it('should respect threshold which is lower than the default 2', () => {
    const customZxcvbn = new ZxcvbnFactory({
      dictionary: {
        ...zxcvbnCommonPackage.dictionary,
        ...zxcvbnEnPackage.dictionary,
      },
      graphs: zxcvbnCommonPackage.adjacencyGraphs,
      translations: zxcvbnEnPackage.translations,
      useLevenshteinDistance: true,
      levenshteinThreshold: 1,
    })
    const result = customZxcvbn.check('eeleephaant')
    expect(
      result.sequence.find(
        (sequenceItem) => sequenceItem.levenshteinDistance !== undefined,
      ),
    ).toBeUndefined()
  })

  it('should respect threshold which is higher than the default 2', () => {
    const customZxcvbn = new ZxcvbnFactory({
      dictionary: {
        ...zxcvbnCommonPackage.dictionary,
        ...zxcvbnEnPackage.dictionary,
      },
      graphs: zxcvbnCommonPackage.adjacencyGraphs,
      translations: zxcvbnEnPackage.translations,
      useLevenshteinDistance: true,
      levenshteinThreshold: 3,
    })
    const result = customZxcvbn.check('eeleephaant')
    expect(result.sequence.length).toStrictEqual(1)
    expect(result.sequence[0].levenshteinDistance).toBeDefined()
  })

  // the l33t matcher runs this once per substituted password against the same
  // dictionaries, and listing the entries of a large dictionary is slow
  it('should list the entries of a dictionary only once', () => {
    const dictionary = toDictionary({ elephant: 1, giraffe: 2 })
    const getEntriesSpy = vi.spyOn(dictionary, 'getEntries')
    expect(findInLevenshteinDictionary('alaphant', dictionary, 2)).toEqual({
      levenshteinDistance: 2,
      levenshteinDistanceEntry: 'elephant',
    })
    expect(findInLevenshteinDictionary('girafe', dictionary, 2)).toEqual({
      levenshteinDistance: 1,
      levenshteinDistanceEntry: 'giraffe',
    })
    expect(getEntriesSpy).toHaveBeenCalledTimes(1)
  })

  it('should return the entry whose edits are cheapest to guess', () => {
    // both are 1 edit away: 'elephants' needs a deletion (9 variations),
    // 'elephan' an inserted letter (8 positions times 26 letters)
    expect(
      findLevenshteinDistance('elephant', { elephants: 1, elephan: 2 }, 2),
    ).toEqual({
      levenshteinDistance: 1,
      levenshteinDistanceEntry: 'elephants',
    })
    expect(
      findLevenshteinDistance('elephant', { elephan: 1, elephants: 2 }, 2),
    ).toEqual({
      levenshteinDistance: 1,
      levenshteinDistanceEntry: 'elephants',
    })
    // until 'elephants' is so rare that 'elephan' costs fewer guesses
    expect(
      findLevenshteinDistance('elephant', { elephan: 1, elephants: 24 }, 2),
    ).toEqual({
      levenshteinDistance: 1,
      levenshteinDistanceEntry: 'elephan',
    })
  })

  describe('getLevenshteinVariations', () => {
    it.each([
      ['passwodx', 'password', 2, 28 * 26],
      ['😀abc', 'abc', 1, 4 * 33],
      ['abc', '😀abc', 1, 4],
      ['', 'abc', 3, 1],
      ['1!', '', 2, 10 * 33],
      ['a'.repeat(100) + '1', 'a'.repeat(100), 1, 101 * 10],
      ['ab', 'ab1', 1, 3],
    ])(
      'counts the cheapest edits for %s given %s and a known distance',
      (word, entry, distance, expected) => {
        expect(getLevenshteinVariations(word, entry, distance)).toBe(expected)
      },
    )

    it.each([
      ['password', 'password', 1],
      // where the edit goes, times what it inserts or substitutes
      ['passwerd', 'password', 8 * 26],
      ['passw0rd', 'password', 8 * 10],
      ['passw!rd', 'password', 8 * 33],
      ['passwoord', 'password', 9 * 26],
      // a deletion only has to be placed
      ['pasword', 'password', 8],
      ['paswerd', 'password', 28 * 26],
      ['password12', 'password', 45 * 10 * 10],
      // deleting the r and appending an x, not substituting d and x
      ['passwodx', 'password', 28 * 26],
      // an emoji is one character
      ['password😀', 'password', 9 * 33],
    ])('tries %s from %s with %i variations', (word, entry, variations) => {
      expect(getLevenshteinVariations(word, entry)).toBe(variations)
    })
  })

  describe('findLevenshteinEntry', () => {
    describe('edit operations', () => {
      it.each([
        { edit: 'an exact match', password: 'password', edits: 0 },
        { edit: 'a substituted character', password: 'passwerd', edits: 1 },
        { edit: 'an inserted character', password: 'passwoord', edits: 1 },
        { edit: 'a deleted character', password: 'pasword', edits: 1 },
        { edit: 'a changed first character', password: 'bassword', edits: 1 },
        { edit: 'a changed last character', password: 'passwort', edits: 1 },
        {
          edit: 'a deletion and a substitution',
          password: 'paswerd',
          edits: 2,
        },
        // levenshtein has no transposition, a swap is two substitutions
        { edit: 'two swapped characters', password: 'passwrod', edits: 2 },
      ])('counts $edit as $edits edit(s)', ({ password, edits }) => {
        expect(findLevenshteinDistance(password, { password: 1 }, 2)).toEqual({
          levenshteinDistance: edits,
          levenshteinDistanceEntry: 'password',
        })
      })
    })

    describe('threshold', () => {
      // the text with its last characters replaced by a letter not in it
      const withSubstitutions = (text: string, count: number) =>
        `${text.slice(0, text.length - count)}${'z'.repeat(count)}`

      const password = 'abcdefghijklmnop'
      // a shorter, a same length and a longer entry, each count edits away
      const entriesWithEdits = (count: number) => [
        password.slice(0, password.length - count),
        withSubstitutions(password, count),
        `${password}${'z'.repeat(count)}`,
      ]

      it.each([0, 1, 2, 3, 4, 5])(
        'allows as many edits as a threshold of %i, whatever the length of the entry',
        (threshold) => {
          entriesWithEdits(threshold).forEach((entry) => {
            expect(
              findLevenshteinDistance(password, { [entry]: 1 }, threshold),
            ).toEqual({
              levenshteinDistance: threshold,
              levenshteinDistanceEntry: entry,
            })
          })
          entriesWithEdits(threshold + 1).forEach((entry) => {
            expect(
              findLevenshteinDistance(password, { [entry]: 1 }, threshold),
            ).toEqual({})
          })
        },
      )

      it.each([1, 2, 3, 4, 5, 8, 9, 12, 16, 20])(
        'allows a threshold of 2 for a password of %i character(s)',
        (length) => {
          const passwordOfLength = 'abcdefghijklmnopqrst'.slice(0, length)
          const entry = withSubstitutions(passwordOfLength, 2)
          expect(
            findLevenshteinDistance(passwordOfLength, { [entry]: 1 }, 2),
          ).toEqual({
            levenshteinDistance: 2,
            levenshteinDistanceEntry: entry,
          })
          const tooFarEntry = withSubstitutions(passwordOfLength, 3)
          expect(
            findLevenshteinDistance(passwordOfLength, { [tooFarEntry]: 1 }, 2),
          ).toEqual({})
        },
      )

      it('allows the threshold for a password shorter than the entry', () => {
        // 2 missing letters are 2 edits, 3 are too many
        expect(findLevenshteinDistance('passwo', { password: 1 }, 2)).toEqual({
          levenshteinDistance: 2,
          levenshteinDistanceEntry: 'password',
        })
        expect(findLevenshteinDistance('passw', { password: 1 }, 2)).toEqual({})
      })

      it('rounds a threshold that is not a whole number down', () => {
        expect(
          findLevenshteinDistance(
            password,
            { [withSubstitutions(password, 2)]: 1 },
            2.5,
          ),
        ).toEqual({
          levenshteinDistance: 2,
          levenshteinDistanceEntry: withSubstitutions(password, 2),
        })
        expect(
          findLevenshteinDistance(
            password,
            { [withSubstitutions(password, 3)]: 1 },
            2.5,
          ),
        ).toEqual({})
        expect(findLevenshteinDistance('pass', { past: 1 }, 1.5)).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'past',
        })
      })

      it('matches the cheapest entry with an infinite threshold', () => {
        // 'xyz' is more common, but its 16 edits cost far more guesses
        expect(
          findLevenshteinDistance(
            password,
            { xyz: 1, [withSubstitutions(password, 1)]: 2 },
            Infinity,
          ),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: withSubstitutions(password, 1),
        })
      })
    })

    describe('short passwords', () => {
      it.each([
        ['a', 'b', 1],
        ['ab', 'abc', 1],
        ['ab', 'cd', 2],
        ['abc', 'a', 2],
        ['cat', 'coats', 2],
      ])('matches %s with %s, %i edit(s) away', (password, entry, edits) => {
        expect(findLevenshteinDistance(password, { [entry]: 1 }, 2)).toEqual({
          levenshteinDistance: edits,
          levenshteinDistanceEntry: entry,
        })
      })

      it.each([
        ['a', 'bcd'],
        ['cat', 'dog'],
      ])("doesn't match %s with %s, 3 edits away", (password, entry) => {
        expect(findLevenshteinDistance(password, { [entry]: 1 }, 2)).toEqual({})
      })
    })

    describe('rank', () => {
      it('prefers a closer entry over a slightly more common one', () => {
        // 'house' ranks first but is 2 edits away, 10 * 26 * 26 variations,
        // 'mouse' only 1, 5 * 26
        expect(
          findLevenshteinDistance('mause', { house: 1, mouse: 2 }, 2),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'mouse',
        })
      })

      it('prefers a much more common entry over a closer one', () => {
        expect(
          findLevenshteinDistance('mause', { house: 1, mouse: 100 }, 2),
        ).toEqual({
          levenshteinDistance: 2,
          levenshteinDistanceEntry: 'house',
        })
      })

      it('returns the most common of equally close entries of the same length', () => {
        expect(
          findLevenshteinDistance('passward', { passwerd: 1, password: 2 }, 2),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'passwerd',
        })
        expect(
          findLevenshteinDistance('passward', { password: 1, passwerd: 2 }, 2),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'password',
        })
      })

      // One entry shorter, one of the same length and one longer, all 1 edit
      // away. The shorter and the same length one take an inserted or
      // substituted letter, 8 * 26 variations, the longer one a deletion, 9.
      const variationsOf: Record<string, number> = {
        abcdefg: 208,
        abcdefgz: 208,
        abcdefghi: 9,
      }
      it.each([
        ['abcdefg', 'abcdefgz', 'abcdefghi'],
        ['abcdefg', 'abcdefghi', 'abcdefgz'],
        ['abcdefgz', 'abcdefg', 'abcdefghi'],
        ['abcdefgz', 'abcdefghi', 'abcdefg'],
        ['abcdefghi', 'abcdefg', 'abcdefgz'],
        ['abcdefghi', 'abcdefgz', 'abcdefg'],
      ])(
        'returns the cheapest of %s, %s and %s, whatever their length',
        (...entries) => {
          // ranks 1, 2 and 100, so each order has a different cheapest entry
          const ranks = [1, 2, 100]
          const entryRanks = Object.fromEntries(
            entries.map((entry, index) => [entry, ranks[index]]),
          )
          const cheapest = [...entries].sort(
            (first, second) =>
              entryRanks[first] * variationsOf[first] -
              entryRanks[second] * variationsOf[second],
          )[0]
          expect(findLevenshteinDistance('abcdefgh', entryRanks, 2)).toEqual({
            levenshteinDistance: 1,
            levenshteinDistanceEntry: cheapest,
          })
        },
      )

      it('goes by rank, not by the order of the keys', () => {
        // Object.keys lists integer-like keys first, in numeric order
        expect(
          findLevenshteinDistance('1234568', { 1234567: 1, 123456: 2 }, 2),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: '1234567',
        })
        expect(
          findLevenshteinDistance('passward', { passwerd: 2, password: 1 }, 2),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'password',
        })
      })

      it('returns the password itself unless a close entry costs fewer guesses', () => {
        // 'password' costs 1 * 8 * 26 guesses, less than rank 500 of 'passwerd'
        expect(
          findLevenshteinDistance(
            'passwerd',
            { password: 1, passwerd: 500 },
            2,
          ),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'password',
        })
        expect(
          findLevenshteinDistance('passwerd', { password: 1, passwerd: 2 }, 2),
        ).toEqual({
          levenshteinDistance: 0,
          levenshteinDistanceEntry: 'passwerd',
        })
        expect(
          findLevenshteinDistance('passwerd', { passwerd: 1, password: 2 }, 2),
        ).toEqual({
          levenshteinDistance: 0,
          levenshteinDistanceEntry: 'passwerd',
        })
      })

      it('skips entries that are too far away', () => {
        expect(
          findLevenshteinDistance(
            'passwurd',
            { pass: 1, dragon: 2, password: 3 },
            2,
          ),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'password',
        })
      })
    })

    describe('without a match', () => {
      it('returns nothing for an empty dictionary', () => {
        expect(findLevenshteinDistance('password', {}, 2)).toEqual({})
      })

      it('returns nothing when no entry is close enough', () => {
        expect(
          findLevenshteinDistance(
            'password',
            { dragon: 1, monkey: 2, sunshine: 3 },
            2,
          ),
        ).toEqual({})
      })

      it('never returns an empty entry', () => {
        // an empty user input ends up as an empty entry
        expect(findLevenshteinDistance('a', { '': 1 }, 2)).toEqual({})
      })

      it('skips an empty entry to find the next one', () => {
        expect(findLevenshteinDistance('a', { '': 1, 'b': 2 }, 2)).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'b',
        })
      })

      it('compares case-sensitively, the caller lowercases the password', () => {
        expect(findLevenshteinDistance('PASSWORD', { password: 1 }, 2)).toEqual(
          {},
        )
      })
    })

    describe('characters', () => {
      it.each([
        ['straße', 'strasse', 2],
        ['cafe', 'café', 1],
        ['пороль', 'пароль', 1],
        ['密吗', '密码', 1],
      ])(
        'counts the edits between %s and %s by letter: %i',
        (password, entry, edits) => {
          expect(findLevenshteinDistance(password, { [entry]: 1 }, 2)).toEqual({
            levenshteinDistance: edits,
            levenshteinDistanceEntry: entry,
          })
        },
      )

      it.each([
        ['p😀ssword', 'password', 1],
        ['password😀', 'password', 1],
        ['password😀😀', 'password', 2],
        ['😀smile', '😁smile', 1],
        ['smile', 'smile😀', 1],
      ])(
        'counts an emoji as one character: %s and %s are %i edit(s) apart',
        (password, entry, edits) => {
          expect(findLevenshteinDistance(password, { [entry]: 1 }, 2)).toEqual({
            levenshteinDistance: edits,
            levenshteinDistanceEntry: entry,
          })
        },
      )

      it('fits an added emoji within a threshold of 1', () => {
        expect(
          findLevenshteinDistance('password😀', { password: 1 }, 1),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'password',
        })
      })

      it("doesn't take an emoji for the noncharacter U+FFFF", () => {
        expect(
          findLevenshteinDistance('pass😀', { 'pass\uffff': 1 }, 2),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'pass\uffff',
        })
      })

      it('counts a digit or symbol in place of a letter as an edit', () => {
        // levenshtein knows nothing about l33t, these are two substitutions
        expect(findLevenshteinDistance('p@ssw0rd', { password: 1 }, 2)).toEqual(
          {
            levenshteinDistance: 2,
            levenshteinDistanceEntry: 'password',
          },
        )
      })
    })

    // an entry with more characters the password doesn't contain (or the
    // other way around) than the threshold is skipped without the distance
    describe('characters only one of them contains', () => {
      it('finds an entry with as many different characters as the threshold', () => {
        // x and y are only in the entry, g and h only in the password
        expect(findLevenshteinDistance('abcdefgh', { abcdefxy: 1 }, 2)).toEqual(
          {
            levenshteinDistance: 2,
            levenshteinDistanceEntry: 'abcdefxy',
          },
        )
        expect(findLevenshteinDistance('abcdefgh', { abcdefxy: 1 }, 1)).toEqual(
          {},
        )
      })

      it('allows as many different characters as a threshold that is not a whole number', () => {
        expect(
          findLevenshteinDistance('abcdefgh', { abcdefxy: 1 }, 2.5),
        ).toEqual({
          levenshteinDistance: 2,
          levenshteinDistanceEntry: 'abcdefxy',
        })
      })

      it('allows any characters with a threshold of Infinity', () => {
        expect(findLevenshteinDistance('abc', { xyz: 1 }, Infinity)).toEqual({
          levenshteinDistance: 3,
          levenshteinDistanceEntry: 'xyz',
        })
      })

      it('counts an emoji the password lacks as one different character', () => {
        expect(
          findLevenshteinDistance('monkeys1', { 'monkeys😀': 1 }, 1),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'monkeys😀',
        })
      })

      it('compares an entry whose different characters are mistaken for the same', () => {
        // l and 0 share a bit, so only the distance rules this entry out
        expect(
          findLevenshteinDistance('llllllll', { '00000000': 1 }, 2),
        ).toEqual({})
        expect(
          findLevenshteinDistance(
            'llllllll',
            { '0lllllll': 2, '00000000': 1 },
            2,
          ),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: '0lllllll',
        })
      })
    })

    describe('dictionaries', () => {
      it('keeps the entries of different dictionaries apart', () => {
        const passwords = { password: 1 }
        const animals = { dragon: 1, monkey: 2 }
        expect(findLevenshteinDistance('passwerd', passwords, 2)).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'password',
        })
        expect(findLevenshteinDistance('passwerd', animals, 2)).toEqual({})
        expect(findLevenshteinDistance('dragan', passwords, 2)).toEqual({})
        expect(findLevenshteinDistance('dragan', animals, 2)).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'dragon',
        })
      })

      it('finds entries of any length in a dictionary it has seen before', () => {
        const dictionary = toDictionary({ ab: 1, abcde: 2, abcdefghij: 3 })
        expect(findInLevenshteinDictionary('ac', dictionary, 2)).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'ab',
        })
        expect(findInLevenshteinDictionary('abcdx', dictionary, 2)).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'abcde',
        })
        expect(
          findInLevenshteinDictionary('abcdefghix', dictionary, 2),
        ).toEqual({
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'abcdefghij',
        })
      })
    })

    // only entries of a length close to the password's are compared, which has
    // to find the same entry as comparing every entry, most common first
    describe('compared with checking every entry', () => {
      // the textbook Levenshtein distance, by character
      const characterDistance = (first: string, second: string) => {
        const secondCharacters = Array.from(second)
        let previousRow = Array.from(
          { length: secondCharacters.length + 1 },
          (_, index) => index,
        )
        Array.from(first).forEach((firstCharacter, firstIndex) => {
          const row = [firstIndex + 1]
          secondCharacters.forEach((secondCharacter, secondIndex) => {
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
        return previousRow[secondCharacters.length]
      }

      // The cheapest entry: the fewest guesses, the password itself on a tie,
      // then the closest length, then the length listed first, then the rank.
      const checkEveryEntry = (
        password: string,
        entryRanks: EntryRanks,
        threshold: number,
      ) => {
        const keys = Object.keys(entryRanks).filter((entry) => entry !== '')
        const length = (text: string) => Array.from(text).length
        const lengthOrder = keys
          .map(length)
          .filter(
            (entryLength, index, all) => all.indexOf(entryLength) === index,
          )
        const sortKey = (entry: string) => [
          entryRanks[entry] * getLevenshteinVariations(password, entry),
          entry === password ? 0 : 1,
          Math.abs(length(entry) - length(password)),
          lengthOrder.indexOf(length(entry)),
          entryRanks[entry],
        ]
        const found = keys
          .filter((entry) => characterDistance(password, entry) <= threshold)
          .sort((first, second) => {
            const firstKey = sortKey(first)
            const secondKey = sortKey(second)
            const index = firstKey.findIndex(
              (value, position) => value !== secondKey[position],
            )
            return index === -1 ? 0 : firstKey[index] - secondKey[index]
          })[0]
        return found === undefined
          ? {}
          : {
              levenshteinDistance: characterDistance(password, found),
              levenshteinDistanceEntry: found,
            }
      }

      it('finds the same entry for random passwords and dictionaries', () => {
        // seeded, so a failure can be reproduced
        let seed = 20261029
        const randomInt = (min: number, max: number) => {
          seed = (seed * 16807) % 2147483647
          return min + (seed % (max - min + 1))
        }
        // few characters, so many words are close to each other
        const characters = ['a', 'b', 'c', '😀']
        const randomCharacter = () =>
          characters[randomInt(0, characters.length - 1)]
        const randomWord = (length: number) =>
          Array.from({ length }, randomCharacter).join('')
        const withRandomEdits = (word: string, edits: number) => {
          const result = Array.from(word)
          for (let edit = 0; edit < edits; edit += 1) {
            const position = randomInt(0, result.length - 1)
            const operation = randomInt(0, 2)
            if (operation === 0) {
              result.splice(position, 0, randomCharacter())
            } else if (operation === 1 && result.length > 1) {
              result.splice(position, 1)
            } else {
              result[position] = randomCharacter()
            }
          }
          return result.join('')
        }
        const thresholds = [0, 1, 1.5, 2, 2.5, 3, 4, Infinity]

        let checks = 0
        let found = 0
        const differences = []
        for (let dictionary = 0; dictionary < 20; dictionary += 1) {
          // with the occasional empty entry
          const words = Array.from({ length: 30 }, () =>
            randomWord(randomInt(0, 12)),
          )
          // shuffled ranks, so they aren't in the order of the keys
          const ranks = words.map((_, index) => index + 1)
          for (let index = ranks.length - 1; index > 0; index -= 1) {
            const other = randomInt(0, index)
            const rank = ranks[index]
            ranks[index] = ranks[other]
            ranks[other] = rank
          }
          const entryRanks = Object.fromEntries(
            words.map((word, index) => [word, ranks[index]]),
          )
          const nonEmptyWords = words.filter((word) => word !== '')
          for (let check = 0; check < 50; check += 1) {
            // every other password is a dictionary word with 0 to 4 edits
            const password =
              check % 2 === 0
                ? randomWord(randomInt(1, 14))
                : withRandomEdits(
                    nonEmptyWords[randomInt(0, nonEmptyWords.length - 1)],
                    randomInt(0, 4),
                  )
            const threshold = thresholds[randomInt(0, thresholds.length - 1)]
            const expected = checkEveryEntry(password, entryRanks, threshold)
            const result = findLevenshteinDistance(
              password,
              entryRanks,
              threshold,
            )
            checks += 1
            if (result.levenshteinDistanceEntry !== undefined) {
              found += 1
            }
            if (
              result.levenshteinDistanceEntry !==
                expected.levenshteinDistanceEntry ||
              result.levenshteinDistance !== expected.levenshteinDistance
            ) {
              differences.push({ password, words, threshold, expected, result })
            }
          }
        }
        expect(differences).toEqual([])
        // make sure plenty of checks found an entry and plenty didn't
        expect(found).toBeGreaterThan(checks / 4)
        expect(found).toBeLessThan((checks * 3) / 4)
      })
    })
  })

  describe('findLevenshteinEntries', () => {
    const findOneByOne = (
      passwords: string[],
      dictionary: LevenshteinDictionary,
      threshold: number,
    ) =>
      passwords.map((password) =>
        findLevenshteinEntry(
          password,
          dictionary,
          threshold,
          dictionary.getRank(password),
        ),
      )
    const findTogether = (
      passwords: string[],
      dictionary: LevenshteinDictionary,
      threshold: number,
    ) =>
      findLevenshteinEntries(
        passwords,
        dictionary,
        threshold,
        passwords.map((password) => dictionary.getRank(password)),
      )

    it('prefers the closer length when guess estimates tie', () => {
      // The batch checks the five-letter group first because of 'abcdy'.
      // For 'abcdef', inserting 'f' and replacing 'x' both cost 6 * 26.
      const dictionary = toDictionary({ abcde: 1, abcdex: 1 })
      const passwords = ['abcdef', 'abcdy']
      expect(getLevenshteinVariations('abcdef', 'abcde', 1)).toBe(6 * 26)
      expect(getLevenshteinVariations('abcdef', 'abcdex', 1)).toBe(6 * 26)
      const together = findTogether(passwords, dictionary, 2)
      expect(together).toEqual(findOneByOne(passwords, dictionary, 2))
      expect(together[0]).toEqual({
        rank: 1,
        entry: 'abcdex',
        distance: 1,
        variations: 6 * 26,
        guesses: 6 * 26,
      })
    })

    it("doesn't list the entries of the dictionary without passwords", () => {
      const getEntries = vi.fn(() => ({ entries: ['abc'], ranks: [1] }))
      const dictionary: LevenshteinDictionary = {
        getEntries,
        getRank: () => undefined,
      }
      expect(findLevenshteinEntries([], dictionary, 2, [])).toEqual([])
      expect(getEntries).not.toHaveBeenCalled()
    })

    it('finds the same entries as findLevenshteinEntry', () => {
      let seed = 1
      // Math.imul keeps the product exact, and the high bits of this
      // generator are much more random than the low ones
      const random = (max: number) => {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
        return Math.floor((seed / 0x80000000) * max)
      }
      const word = () =>
        Array.from({ length: 3 + random(6) }, () => 'abcde'[random(5)]).join('')
      for (let run = 0; run < 500; run += 1) {
        const entryRanks: EntryRanks = {}
        const size = 1 + random(30)
        // few different ranks, so many entries share one
        const maxRank = 1 + random(size)
        for (let entry = 0; entry < size; entry += 1) {
          entryRanks[word()] = 1 + random(maxRank)
        }
        const dictionary = toDictionary(entryRanks)
        const passwords = Array.from({ length: 1 + random(12) }, word)
        const threshold = 1 + random(3)
        expect(findTogether(passwords, dictionary, threshold)).toEqual(
          findOneByOne(passwords, dictionary, threshold),
        )
      }
    })
  })

  describe('dictionary matcher', () => {
    const options = new Options({
      dictionary: { words: ['password', 'dragon', 'monkey'] },
      useLevenshteinDistance: true,
    })
    const matchDictionary = new MatchDictionary(options)
    // the levenshtein matches of the full password, not of its tokens
    const levenshteinMatches = (password: string, matches: DictionaryMatch[]) =>
      matches.filter(
        (match) =>
          match.levenshteinDistance !== undefined &&
          match.i === 0 &&
          match.j === password.length - 1,
      )

    it('matches a mistyped password with the entry it is close to', () => {
      expect(matchDictionary.match({ password: 'passwerd' })).toEqual([
        {
          pattern: 'dictionary',
          i: 0,
          j: 7,
          token: 'passwerd',
          matchedWord: 'passwerd',
          levenshteinVariations: 8 * 26,
          rank: 1,
          dictionaryName: 'words',
          reversed: false,
          l33t: false,
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'password',
        },
      ])
    })

    it('takes the rank of the entry it matched', () => {
      expect(
        levenshteinMatches(
          'monkee',
          matchDictionary.match({ password: 'monkee' }),
        ),
      ).toMatchObject([
        {
          rank: 3,
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'monkey',
        },
      ])
    })

    it('lowercases the password but keeps the original token', () => {
      expect(
        levenshteinMatches(
          'PassWerd',
          matchDictionary.match({ password: 'PassWerd' }),
        ),
      ).toMatchObject([
        {
          token: 'PassWerd',
          matchedWord: 'passwerd',
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'password',
        },
      ])
    })

    it("doesn't add a distance to an exact match", () => {
      const matches = matchDictionary.match({ password: 'password' })
      expect(matches).toHaveLength(1)
      expect(matches[0]).not.toHaveProperty('levenshteinDistance')
      expect(matches[0]).not.toHaveProperty('levenshteinDistanceEntry')
    })

    it('only compares the full password, not the words in it', () => {
      // 'dragon' is found as it is, 'passwerd' isn't compared on its own
      const password = 'dragonpasswerd'
      const matches = matchDictionary.match({ password })
      expect(matches.map((match) => match.token)).toEqual(['dragon'])
      expect(levenshteinMatches(password, matches)).toEqual([])
    })

    it('is off unless useLevenshteinDistance is set', () => {
      const withoutLevenshtein = new MatchDictionary(
        new Options({ dictionary: { words: ['password'] } }),
      )
      expect(withoutLevenshtein.match({ password: 'passwerd' })).toEqual([])
    })

    const withThreshold = (levenshteinThreshold: number) =>
      new MatchDictionary(
        new Options({
          dictionary: { words: ['password'] },
          useLevenshteinDistance: true,
          levenshteinThreshold,
        }),
      )

    it('uses the levenshteinThreshold option', () => {
      // 'password123' is 3 edits away from 'password'
      expect(
        levenshteinMatches(
          'password123',
          withThreshold(2).match({ password: 'password123' }),
        ),
      ).toEqual([])
      expect(
        levenshteinMatches(
          'password123',
          withThreshold(3).match({ password: 'password123' }),
        ),
      ).toMatchObject([
        { levenshteinDistance: 3, levenshteinDistanceEntry: 'password' },
      ])
    })

    it('matches nothing with a levenshteinThreshold of 0', () => {
      expect(withThreshold(0).match({ password: 'passwerd' })).toEqual([])
    })

    it.each([2.5, Infinity])(
      'matches with a levenshteinThreshold of %d',
      (levenshteinThreshold) => {
        expect(
          withThreshold(levenshteinThreshold).match({ password: 'passwerd' }),
        ).toMatchObject([
          { levenshteinDistance: 1, levenshteinDistanceEntry: 'password' },
        ])
      },
    )

    it('counts an emoji as one character when the password is longer than every entry', () => {
      // 12 code units, but 10 characters: 2 more than 'password'
      expect(
        levenshteinMatches(
          'password😀😀',
          matchDictionary.match({ password: 'password😀😀' }),
        ),
      ).toMatchObject([
        { levenshteinDistance: 2, levenshteinDistanceEntry: 'password' },
      ])
    })

    it('prefers a close entry over the exact password when it costs fewer guesses', () => {
      // 'password' costs 8 * 26 guesses, 'passwerd' has rank 300
      const filler = Array.from({ length: 298 }, (_, index) => `filler${index}`)
      const matcher = new MatchDictionary(
        new Options({
          dictionary: { words: ['password', ...filler, 'passwerd'] },
          useLevenshteinDistance: true,
        }),
      )
      expect(matcher.match({ password: 'passwerd' })).toEqual([
        {
          pattern: 'dictionary',
          i: 0,
          j: 7,
          token: 'passwerd',
          matchedWord: 'passwerd',
          levenshteinVariations: 8 * 26,
          rank: 1,
          dictionaryName: 'words',
          reversed: false,
          l33t: false,
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'password',
        },
      ])
    })

    describe('diceware', () => {
      // a diceware word is scored as picked at random, not as a typo
      const filler = Array.from({ length: 298 }, (_, index) => `filler${index}`)
      const words = ['password', ...filler, 'passwerd']
      const matchWith = (
        dictionary: Record<string, string[]>,
        password: string,
      ) =>
        new MatchDictionary(
          new Options({ dictionary, useLevenshteinDistance: true }),
        ).match({ password })

      it('keeps the exact match of a rare word', () => {
        const matches = matchWith({ diceware: words }, 'passwerd')
        expect(matches).toHaveLength(1)
        expect(matches[0].rank).toBe(300)
        expect(matches[0].levenshteinDistanceEntry).toBeUndefined()
      })

      it('never matches a close word', () => {
        expect(matchWith({ diceware: words }, 'passwqrd')).toEqual([])
        expect(matchWith({ words }, 'passwqrd')).toMatchObject([
          { rank: 1, levenshteinDistanceEntry: 'password' },
        ])
      })

      it('never matches a close word to a l33t variant', () => {
        const check = (dictionary: Record<string, string[]>) =>
          new ZxcvbnFactory({ dictionary, useLevenshteinDistance: true })
            .check('p4sswqrd')
            .sequence.map((match) => match.levenshteinDistanceEntry)
        expect(check({ diceware: words })).toEqual([undefined])
        expect(check({ words })).toEqual(['password'])
      })
    })

    it('keeps the exact match when no close entry is cheaper', () => {
      const matcher = new MatchDictionary(
        new Options({
          dictionary: { words: ['dragon', 'password', 'passwerd'] },
          useLevenshteinDistance: true,
        }),
      )
      expect(matcher.match({ password: 'passwerd' })).toEqual([
        {
          pattern: 'dictionary',
          i: 0,
          j: 7,
          token: 'passwerd',
          matchedWord: 'passwerd',
          rank: 3,
          dictionaryName: 'words',
          reversed: false,
          l33t: false,
        },
      ])
    })

    it('compares the password with each dictionary', () => {
      const matcher = new MatchDictionary(
        new Options({
          dictionary: { d1: ['password'], d2: ['passwork'] },
          useLevenshteinDistance: true,
        }),
      )
      expect(matcher.match({ password: 'passwerk' })).toMatchObject([
        {
          dictionaryName: 'd1',
          levenshteinDistance: 2,
          levenshteinDistanceEntry: 'password',
        },
        {
          dictionaryName: 'd2',
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'passwork',
        },
      ])
    })

    it('looks for a close entry in a dictionary without the exact password', () => {
      const matcher = new MatchDictionary(
        new Options({
          dictionary: { d1: ['password'], d2: ['passwerd'] },
          useLevenshteinDistance: true,
        }),
      )
      const matches = matcher.match({ password: 'passwerd' })
      expect(matches).toHaveLength(2)
      expect(matches[0]).toMatchObject({
        dictionaryName: 'd1',
        levenshteinDistance: 1,
        levenshteinDistanceEntry: 'password',
      })
      expect(matches[1]).toMatchObject({ dictionaryName: 'd2', rank: 1 })
      expect(matches[1]).not.toHaveProperty('levenshteinDistance')
    })

    it('matches a mistyped user input', () => {
      const userInputsOptions = options.getUserInputsOptions([
        'JohnSmith',
        19850412,
      ])
      expect(
        levenshteinMatches(
          'jonsmith',
          matchDictionary.match({ password: 'jonsmith', userInputsOptions }),
        ),
      ).toMatchObject([
        {
          dictionaryName: 'userInputs',
          rank: 1,
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'johnsmith',
        },
      ])
      expect(
        levenshteinMatches(
          '19850413',
          matchDictionary.match({ password: '19850413', userInputsOptions }),
        ),
      ).toMatchObject([
        {
          dictionaryName: 'userInputs',
          rank: 2,
          levenshteinDistance: 1,
          levenshteinDistanceEntry: '19850412',
        },
      ])
    })

    it('matches a mistyped password written backwards', () => {
      expect(
        levenshteinMatches(
          'drewssap',
          new MatchReverse(options).match({ password: 'drewssap' }),
        ),
      ).toEqual([
        {
          pattern: 'dictionary',
          i: 0,
          j: 7,
          token: 'drewssap',
          matchedWord: 'passwerd',
          levenshteinVariations: 8 * 26,
          rank: 1,
          dictionaryName: 'words',
          reversed: true,
          l33t: false,
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'password',
        },
      ])
    })

    it('matches a mistyped password with l33t substitutions', () => {
      expect(
        levenshteinMatches(
          'p4sswerd',
          new MatchL33t(options).match({ password: 'p4sswerd' }),
        ),
      ).toEqual([
        {
          pattern: 'dictionary',
          i: 0,
          j: 7,
          token: 'p4sswerd',
          matchedWord: 'passwerd',
          levenshteinVariations: 8 * 26,
          rank: 1,
          dictionaryName: 'words',
          reversed: false,
          l33t: true,
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'password',
          subs: [{ letter: 'a', substitution: '4' }],
          subDisplay: '4 -> a',
        },
      ])
    })

    it('matches a l33t password only once all substitutions are made', () => {
      // 'p4ssworf' and 'passw0rf' are only partly substituted
      expect(
        levenshteinMatches(
          'p4ssw0rf',
          new MatchL33t(options).match({ password: 'p4ssw0rf' }),
        ),
      ).toMatchObject([
        {
          token: 'p4ssw0rf',
          matchedWord: 'passworf',
          levenshteinDistance: 1,
          levenshteinDistanceEntry: 'password',
          subs: [
            { letter: 'a', substitution: '4' },
            { letter: 'o', substitution: '0' },
          ],
        },
      ])
    })
  })

  describe('password strength', () => {
    const zxcvbnWithoutLevenshtein = new ZxcvbnFactory({
      dictionary: {
        ...zxcvbnCommonPackage.dictionary,
        ...zxcvbnEnPackage.dictionary,
      },
      graphs: zxcvbnCommonPackage.adjacencyGraphs,
      translations: zxcvbnEnPackage.translations,
    })

    it.each([
      // 'passwerd' is in the password list too, but far less common
      ['passwerd', 'password'],
      ['sunshien', 'sunshine'],
      ['baseabll', 'baseball'],
      ['iloveyuo', 'iloveyou'],
      ['shadwo', 'shadow'],
      ['qwertyiop', 'qwertyuiop'],
      ['dargon', 'dragon'],
      ['monkye', 'monkey'],
    ])('rates %s as a mistyped %s', (password, entry) => {
      const result = zxcvbn.check(password)
      expect(result.sequence).toHaveLength(1)
      expect(result.sequence[0].levenshteinDistanceEntry).toBe(entry)
      expect(result.guesses).toBeLessThan(
        zxcvbnWithoutLevenshtein.check(password).guesses,
      )
    })

    // https://github.com/zxcvbn-ts/zxcvbn/issues/360
    it.each([
      'pa55wQrdZ',
      'Contsoo',
      'sucozss',
      'btccay',
      'dragon7Q',
      'monkey!!',
    ])(
      'charges the edits of %s, so it is no weaker than without levenshtein by more than the edits are worth',
      (password) => {
        const result = zxcvbn.check(password)
        result.sequence
          .filter((match) => match.levenshteinDistanceEntry !== undefined)
          .forEach((match) => {
            expect(match.levenshteinVariations).toBeGreaterThan(1)
            expect(match.guesses).toBeGreaterThanOrEqual(
              match.rank * match.levenshteinVariations!,
            )
          })
        expect(result.score).toBeGreaterThan(0)
      },
    )

    it('rates most random strings as without levenshtein', () => {
      // seeded, so a failure can be reproduced
      let seed = 360
      const random = (max: number) => {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
        return Math.floor((seed / 0x80000000) * max)
      }
      let lower = 0
      let zero = 0
      const count = 300
      for (let check = 0; check < count; check += 1) {
        const password = Array.from({ length: 7 }, () =>
          String.fromCharCode(97 + random(26)),
        ).join('')
        const { score } = zxcvbn.check(password)
        if (score < zxcvbnWithoutLevenshtein.check(password).score) {
          lower += 1
        }
        if (score === 0) {
          zero += 1
        }
      }
      expect(lower / count).toBeLessThan(0.05)
      expect(zero).toBe(0)
    })

    it("doesn't change the rating of a password in a dictionary", () => {
      expect(zxcvbn.check('password').guesses).toBe(
        zxcvbnWithoutLevenshtein.check('password').guesses,
      )
    })
  })
})
