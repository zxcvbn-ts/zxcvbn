import { ZxcvbnFactory } from '../../../src'
import wordSequences from '../../../../../languages/en/src/wordSequences.json'
import wordSequencesZh from '../../../../../languages/zh/src/wordSequences.json'
import scoring from '../../../src/matcher/wordSequence/scoring'
import feedback from '../../../src/matcher/wordSequence/feedback'
import Options from '../../../src/Options'
import utils from '../../../src/scoring/utils'
import { WORD_SEQUENCE_SEPARATOR_CHARS } from '../../../src/data/const'
import Matching from '../../../src/Matching'
import Scoring from '../../../src/scoring'
import {
  getCandidate,
  UNREAD,
} from '../../../src/matcher/wordSequence/candidates'
import { Matcher, MatcherBaseClass, MatchExtended } from '../../../src/types'

describe('WordSequence Matcher', () => {
  let zxcvbn: ZxcvbnFactory

  beforeEach(() => {
    // Create a custom dictionary with all word sequences
    const customDictionary = {
      ...wordSequences,
    }

    zxcvbn = new ZxcvbnFactory({
      dictionary: customDictionary,
    })
  })

  describe('Words that start with a shorter one', () => {
    // the words of each sequence the result is made of
    const sequenceWords = (password: string, userInputs?: string[]) =>
      zxcvbn
        .check(password, userInputs)
        .sequence.flatMap((match) =>
          match.pattern === 'wordSequence' ? [match.words] : [],
        )

    it.each<[string, string[]]>([
      ['nineteentwo', ['nineteen', 'two']],
      ['twonineteen', ['two', 'nineteen']],
      [
        'northeast.northwest.southeast',
        ['northeast', 'northwest', 'southeast'],
      ],
      // "northwest" isn't followed by a word, but ends the sequence
      ['northeastnorthwest!', ['northeast', 'northwest']],
    ])('should read %s as %j', (password, words) => {
      expect(sequenceWords(password)).toEqual([words])
    })

    it('should not let a word from another list change the reading', () => {
      // a user input "ree" follows "nineteenth", but not in the same list
      expect(sequenceWords('nineteenThreeTwo', ['ree'])).toEqual([
        ['nineteen', 'three', 'two'],
      ])
    })

    it('should mix short and long words in one sequence', () => {
      // "shisan" (13) after "er" (2), not "ershi" (20) and "san" (3)
      const zxcvbnZh = new ZxcvbnFactory({ dictionary: { ...wordSequencesZh } })
      const wordSequenceMatch = zxcvbnZh
        .check('yiershisan')
        .sequence.find((match) => match.pattern === 'wordSequence')

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['yi', 'er', 'shisan'])
      }
    })

    it('should end a sequence early when the rest is cheaper otherwise', () => {
      // "second third" and the repeated "eleventh", not one sequence of four
      expect(sequenceWords('secondthirdeleventheleventh')).toEqual([
        ['second', 'third'],
      ])
    })

    it('should keep an early ending in a short unambiguous sequence', () => {
      expect(sequenceWords('sevenEightTwoOneSeven')).toEqual([
        ['seven', 'eight'],
        ['two', 'one', 'seven'],
      ])
    })

    it('should preserve a later sequence before a separator run under budget pressure', () => {
      const password = `${'a'.repeat(14)}oneTwo${'._'.repeat(5)}three`
      const result = zxcvbn.check(password, ['a', 'aa'])

      expect(result.score).toBe(3)
      expect(result.sequence).toContainEqual(
        expect.objectContaining({ pattern: 'wordSequence', token: 'oneTwo' }),
      )
    })

    it('should explore alternate word boundaries after an ambiguous prefix', () => {
      const password = `${'a'.repeat(24)}!nineteentwo`

      expect(sequenceWords(password, ['a', 'aa'])).toContainEqual([
        'nineteen',
        'two',
      ])
    })

    it('should keep a long reading when another list matches shorter words', () => {
      const words = wordSequences['intermediateDirections-en'].flatMap((word) =>
        Array.from({ length: 6 }, () => word),
      )
      expect(sequenceWords(words.join(' '))).toEqual([words])
    })

    it('should stop at the end of a consecutive run', () => {
      const words = sequenceWords(
        'one two three four five six ten nine eight seven',
      )
      expect(words).toEqual([
        ['one', 'two', 'three', 'four', 'five', 'six'],
        ['ten', 'nine', 'eight', 'seven'],
      ])
    })

    it('should stay fast when every position holds several words', () => {
      // every "-teen" word starts with a shorter one
      const teens = ['nineteen', 'seventeen', 'eighteen', 'sixteen', 'fourteen']
      const result = zxcvbn.check(
        [...teens, ...teens.reverse(), ...teens.slice(1)].join(''),
      )
      expect(result.calcTime).toBeLessThan(1000)
      expect(
        result.sequence.some((match) => match.pattern === 'wordSequence'),
      ).toBe(true)
    })
  })

  describe('Cardinal Numbers', () => {
    it('should detect camelCase cardinal number sequences', () => {
      const result = zxcvbn.check('oneTwoThree')
      // console.log(result)
      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['one', 'two', 'three'])
        expect(wordSequenceMatch.wordCount).toBe(3)
        expect(wordSequenceMatch.dictionaryName).toBe('cardinalNumbers-en')
      }
    })

    it('should detect snake_case cardinal number sequences', () => {
      const result = zxcvbn.check('four_five_six')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['four', 'five', 'six'])
        expect(wordSequenceMatch.wordCount).toBe(3)
      }
    })

    it('should detect reverse camelCase cardinal number sequences', () => {
      const result = zxcvbn.check('ThreeTwoOne')
      // console.log(result)
      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['three', 'two', 'one'])
        expect(wordSequenceMatch.wordCount).toBe(3)
        expect(wordSequenceMatch.dictionaryName).toBe('cardinalNumbers-en')
      }
    })

    it('should detect l33t camelCase cardinal number sequences', () => {
      const result = zxcvbn.check('Thr33Tw0One')
      // console.log(result)
      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['three', 'two', 'one'])
        expect(wordSequenceMatch.wordCount).toBe(3)
        expect(wordSequenceMatch.dictionaryName).toBe('cardinalNumbers-en')
      }
    })

    it('should detect dot-separated cardinal number sequences', () => {
      const result = zxcvbn.check('seven.eight.nine')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['seven', 'eight', 'nine'])
        expect(wordSequenceMatch.wordCount).toBe(3)
      }
    })

    it.each([
      ['sevenNineteenTwo', ['seven', 'nineteen', 'two']],
      ['seven.nineteen.two', ['seven', 'nineteen', 'two']],
      ['sevenEighteenTwo', ['seven', 'eighteen', 'two']],
      ['sixSeventeenTwo', ['six', 'seventeen', 'two']],
      // "nineteenth" would leave "ree"
      ['nineteenThreeTwo', ['nineteen', 'three', 'two']],
      ['nineteenthree', ['nineteen', 'three']],
      ['fourteenthree', ['fourteen', 'three']],
    ])(
      'should read the whole word in %s, not a shorter word it starts with',
      (password, words) => {
        const wordSequenceMatch = zxcvbn
          .check(password)
          .sequence.find((match) => match.pattern === 'wordSequence')

        expect(wordSequenceMatch).toBeDefined()
        if (wordSequenceMatch?.pattern === 'wordSequence') {
          expect(wordSequenceMatch.words).toEqual(words)
        }
      },
    )

    it.each(['fourthree', 'fourThree', 'sevenThirteen'])(
      'should still read %s as cardinals, not as an ordinal and a rest',
      (password) => {
        const wordSequenceMatch = zxcvbn
          .check(password)
          .sequence.find((match) => match.pattern === 'wordSequence')

        expect(wordSequenceMatch).toBeDefined()
        if (wordSequenceMatch?.pattern === 'wordSequence') {
          expect(wordSequenceMatch.dictionaryName).toBe('cardinalNumbers-en')
        }
      },
    )

    it('should detect space-separated cardinal number sequences', () => {
      const result = zxcvbn.check('ten eleven twelve')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['ten', 'eleven', 'twelve'])
        expect(wordSequenceMatch.wordCount).toBe(3)
      }
    })
  })

  describe('Days of Week', () => {
    it('should detect days of week sequences', () => {
      const result = zxcvbn.check('mondayTuesdayWednesday')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual([
          'monday',
          'tuesday',
          'wednesday',
        ])
        expect(wordSequenceMatch.wordCount).toBe(3)
      }
    })
  })

  describe('Months', () => {
    it('should detect month sequences', () => {
      const result = zxcvbn.check('january-february-march')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual([
          'january',
          'february',
          'march',
        ])
        expect(wordSequenceMatch.wordCount).toBe(3)
      }
    })
  })

  describe('Rainbow Colors', () => {
    it('should detect rainbow color sequences', () => {
      const result = zxcvbn.check('redOrangeYellow')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['red', 'orange', 'yellow'])
        expect(wordSequenceMatch.wordCount).toBe(3)
      }
    })
  })

  describe('Military Alphabet', () => {
    it('should detect military alphabet sequences', () => {
      const result = zxcvbn.check('alpha_bravo_charlie')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['alpha', 'bravo', 'charlie'])
        expect(wordSequenceMatch.wordCount).toBe(3)
      }
    })
  })

  describe('Planets', () => {
    it('should detect planet sequences', () => {
      const result = zxcvbn.check('mercuryVenusEarth')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['mercury', 'venus', 'earth'])
        expect(wordSequenceMatch.wordCount).toBe(3)
      }
    })
  })

  describe('Zodiac Signs', () => {
    it('should detect zodiac sign sequences', () => {
      const result = zxcvbn.check('aries-taurus-gemini')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['aries', 'taurus', 'gemini'])
        expect(wordSequenceMatch.wordCount).toBe(3)
      }
    })
  })

  describe('Chinese Zodiac', () => {
    it('should detect Chinese zodiac sequences', () => {
      const result = zxcvbn.check('ratOxTiger')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['rat', 'ox', 'tiger'])
        expect(wordSequenceMatch.wordCount).toBe(3)
      }
    })
  })

  describe('Mixed Sequences', () => {
    it('should not join words from different lists', () => {
      const result = zxcvbn.check('oneMondayRed')

      expect(
        result.sequence.some((match) => match.pattern === 'wordSequence'),
      ).toBe(false)
    })

    it('should split at the switch to another list', () => {
      const words = zxcvbn
        .check('oneTwoMondayTuesday')
        .sequence.map(
          (match) => match.pattern === 'wordSequence' && match.words,
        )

      expect(words).toEqual([
        ['one', 'two'],
        ['monday', 'tuesday'],
      ])
    })

    it.each(['pluto yellow zulu nine', 'NeptuneVioletXrayFridayAquarius'])(
      'should score %s like separate words',
      (password) => {
        expect(zxcvbn.check(password).score).toBe(4)
      },
    )
  })

  describe('Edge Cases', () => {
    it('should detect sequences with one-character uppercase separators (isCamelCase logic)', () => {
      // "oneTwo" -> textBetween.length === 1 and it is 'T' (uppercase)
      const result = zxcvbn.check('oneTwo')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['one', 'two'])
      }
    })

    it('should detect ascending sequences based on dictionary rank', () => {
      // Assuming words in wordSequences.json are in order of frequency/rank
      const result = zxcvbn.check('oneTwoThree')
      const match = result.sequence.find(
        (m) => m.pattern === 'wordSequence',
      ) as any
      expect(match.ascending).toBe(true)
    })

    it('should detect non-ascending sequences based on dictionary rank', () => {
      const result = zxcvbn.check('threeTwoOne')
      const match = result.sequence.find(
        (m) => m.pattern === 'wordSequence',
      ) as any
      expect(match.ascending).toBe(false)
    })

    it('should leave one word over and over to the repeat matcher', () => {
      const result = zxcvbn.check('monkeymonkeymonkey')
      expect(result.sequence.map((match) => match.pattern)).toEqual(['repeat'])
    })

    it('should keep a repeated word between other words of the list', () => {
      const result = zxcvbn.check('oneOneTwo')
      expect(result.sequence[0]).toMatchObject({
        pattern: 'wordSequence',
        words: ['one', 'one', 'two'],
        order: 'sorted',
      })
    })

    it('should not join the same list in another language', () => {
      const multiLanguage = new ZxcvbnFactory({
        dictionary: { 'months-pl': ['styczen'], ...wordSequences },
      })
      const result = multiLanguage.check('styczenFebruaryMarch')

      expect(
        result.sequence.map(
          (match) => match.pattern === 'wordSequence' && match.words,
        ),
      ).toEqual([false, ['february', 'march']])
    })

    it('should join a word that is in two lists', () => {
      // november is matched as a month, it ranks better there
      const match = zxcvbn
        .check('mikeNovemberOscar')
        .sequence.find((m) => m.pattern === 'wordSequence')

      expect(match?.token).toBe('mikeNovemberOscar')
    })

    it.each([
      ['mikeNovember', true],
      ['novemberMike', false],
    ])(
      'should take the list and order of %s from the shared list',
      (password, ascending) => {
        // november is matched as a month, but the words only share the military list
        const match = zxcvbn
          .check(password)
          .sequence.find((m) => m.pattern === 'wordSequence')

        expect(match).toMatchObject({
          dictionaryName: 'militaryAlphabet-en',
          ascending,
        })
      },
    )

    it('should take the words of a user input from the shared list', () => {
      const match = zxcvbn
        .check('0neTwoThree', ['0ne'])
        .sequence.find((m) => m.pattern === 'wordSequence')

      expect(match).toMatchObject({
        dictionaryName: 'cardinalNumbers-en',
        words: ['one', 'two', 'three'],
        ascending: true,
      })
    })

    it('should not join words that share a list only pairwise', () => {
      // mike and november are military, november and december months
      const result = zxcvbn.check('mikeNovemberDecember')

      expect(result.sequence.map((match) => match.token)).not.toContain(
        'mikeNovemberDecember',
      )
    })

    it('should join a user input that is also in another list', () => {
      const result = zxcvbn.check('HansJanuaryZimmer', [
        'Hans',
        'January',
        'Zimmer',
      ])

      expect(result.sequence).toHaveLength(1)
      expect(result.sequence[0].pattern).toBe('wordSequence')
    })

    it('should join a user input whose l33t reading is in the list', () => {
      // the user input 0ne is kept, the l33t one holds the list
      const match = zxcvbn
        .check('0neTwoThree', ['0ne'])
        .sequence.find((m) => m.pattern === 'wordSequence')

      expect(match?.token).toBe('0neTwoThree')
    })

    it('should join words whose shared list is neither kept match', () => {
      const multiLanguage = new ZxcvbnFactory({
        dictionary: {
          'months-xx': ['april'],
          'months-yy': ['may'],
          ...wordSequences,
        },
      })
      const match = multiLanguage
        .check('aprilMayJune')
        .sequence.find((m) => m.pattern === 'wordSequence')

      expect(match?.token).toBe('aprilMayJune')
    })

    it.each(['marchAprilMay', 'aprilMayJune'])(
      'should join %s when april is matched in another language',
      (password) => {
        // listed first, so its april is the match that is kept
        const multiLanguage = new ZxcvbnFactory({
          dictionary: {
            'months-xx': ['januar', 'februar', 'maerz', 'april'],
            ...wordSequences,
          },
        })
        const match = multiLanguage
          .check(password)
          .sequence.find((m) => m.pattern === 'wordSequence')

        expect(match?.token).toBe(password)
      },
    )

    it('should detect sequences with custom separators', () => {
      // Dots and spaces are allowed as per separators array in matching.ts
      const result = zxcvbn.check('one.two three')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['one', 'two', 'three'])
      }
    })

    it('should not detect sequences with invalid separators', () => {
      // '+' is not in the separators list
      const result = zxcvbn.check('one+two+three')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeUndefined()
    })

    it('should handle gaps by creating multiple sequences', () => {
      const result = zxcvbn.check('oneTwo XXX threeFour')
      const matches = result.sequence.filter(
        (m) => m.pattern === 'wordSequence',
      )

      expect(matches.length).toBe(2)
      expect((matches[0] as any).words).toEqual(['one', 'two'])
      expect((matches[1] as any).words).toEqual(['three', 'four'])
    })

    it('should detect very long sequences', () => {
      const result = zxcvbn.check(
        'one_two_three_four_five_six_seven_eight_nine_ten',
      )
      const match = result.sequence.find(
        (m) => m.pattern === 'wordSequence',
      ) as any

      expect(match).toBeDefined()
      expect(match.wordCount).toBe(10)
    })

    it('should not detect single words as sequences', () => {
      const result = zxcvbn.check('one')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeUndefined()
    })

    it('should not detect non-consecutive words as sequences', () => {
      const result = zxcvbn.check('oneXctwoYcthree')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeUndefined()
    })

    it('should handle mixed case sequences', () => {
      const result = zxcvbn.check('OneTwoThree')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['one', 'two', 'three'])
        expect(wordSequenceMatch.wordCount).toBe(3)
      }
    })
  })

  describe('Scoring and Feedback', () => {
    it('should provide appropriate scoring for word sequences', () => {
      const result = zxcvbn.check('oneTwoThree')

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch) {
        // Word sequences should have higher guesses than individual words
        expect(wordSequenceMatch.guesses).toBeGreaterThan(1)
      }
    })

    it.each([
      ['oneTwoThree', 'consecutive', 20],
      ['threeTwoOne', 'consecutive', 20],
      ['oneThreeSeven', 'sorted', 20],
      ['sevenTwoNine', 'unordered', 20],
      ['zuluMikeOscarKilo', 'unordered', 26],
    ])(
      'should read %s as %s from a list of %i',
      (password, order, listSize) => {
        const result = zxcvbn.check(password)

        expect(result.sequence).toHaveLength(1)
        expect(result.sequence[0]).toMatchObject({
          pattern: 'wordSequence',
          order,
          listSize,
        })
      },
    )

    it('should charge random words from a list for each pick', () => {
      const result = zxcvbn.check('zuluMikeOscarKilo')

      // the words could be any of the 26 ** 4 picks from the list
      expect(result.guesses).toBeGreaterThan(26 ** 4)
      expect(result.guesses).toBeGreaterThan(
        zxcvbn.check('kiloLimaMikeNovember').guesses * 1000,
      )
    })

    it('should keep words in list order cheap however many there are', () => {
      const result = zxcvbn.check('januaryFebruaryMarchAprilMayJuneJulyAugust')

      expect(result.sequence).toHaveLength(1)
      expect(result.score).toBe(0)
    })

    it('should read a word in two lists from the cheapest list', () => {
      // mike and november are military words in a row, november is also a month
      const result = zxcvbn.check('mikeNovember')

      expect(result.sequence[0]).toMatchObject({
        dictionaryName: 'militaryAlphabet-en',
        order: 'consecutive',
      })
    })

    it('should provide feedback for word sequences', () => {
      const result = zxcvbn.check('oneTwoThree')

      // Should have suggestions about word sequences
      expect(result.feedback.suggestions.length).toBeGreaterThan(0)
    })
  })

  describe('Multiple Sequences', () => {
    it('should handle multiple sequences in the same password', () => {
      const result = zxcvbn.check('oneTwoThree_fourFiveSix')

      const wordSequenceMatches = result.sequence.filter(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatches.length).toBeGreaterThan(0)

      // Should find both sequences
      const hasFirstSequence = wordSequenceMatches.some(
        (match) =>
          match.words?.includes('one') &&
          match.words.includes('two') &&
          match.words.includes('three'),
      )
      const hasSecondSequence = wordSequenceMatches.some(
        (match) =>
          match.words?.includes('four') &&
          match.words.includes('five') &&
          match.words.includes('six'),
      )

      expect(hasFirstSequence).toBe(true)
      expect(hasSecondSequence).toBe(true)
    })
  })

  describe('Candidates', () => {
    const password = 'one two three four five six seven eight'
    const matchesOf = (forScoring: boolean) => {
      const options = new Options({ dictionary: { ...wordSequences } })
      const matches = new Matching(options).match(password, undefined, {
        forScoring,
      }) as MatchExtended[]
      return {
        options,
        matches,
        sequences: matches.filter((match) => match.pattern === 'wordSequence'),
      }
    }

    it('should read the words of every sequence it hands out', () => {
      const { sequences } = matchesOf(false)
      expect(sequences.length).toBeGreaterThan(1)
      sequences.forEach((match) => {
        expect(match.words).toHaveLength(match.wordCount)
        expect(match.separators).toHaveLength(match.wordCount - 1)
      })
    })

    it('should price a copy of a match it hands out by the copy', () => {
      const { sequences } = matchesOf(false)
      const [match] = sequences
      if (match.pattern !== 'wordSequence') throw new Error('no sequence')
      expect(getCandidate(match)).toBeUndefined()
      // a custom matcher's copy, from a longer list
      const copy = { ...match, listSize: match.listSize * 10 }
      expect(getCandidate(copy)).toBeUndefined()
      expect(scoring(copy)).toBeGreaterThan(scoring(match))
    })

    it('should only read the words of the sequences scoring picks', () => {
      const { options, matches, sequences } = matchesOf(true)
      const { sequence } = new Scoring(options).mostGuessableMatchSequence(
        password,
        matches,
      )
      const picked = sequence.filter(
        (match) => match.pattern === 'wordSequence',
      )
      expect(picked).toHaveLength(1)
      expect(getCandidate(picked[0])).toBeUndefined()
      expect(picked[0]).toMatchObject({
        words: password.split(' '),
        separators: Array(7).fill(' '),
      })
      sequences
        .filter((match) => !picked.some((pick) => pick === match))
        .forEach((match) => {
          expect(match.words).toBe(UNREAD)
        })
    })

    it('should score a custom match by its public fields only', () => {
      // a custom matcher's match, with fields the built-in matcher uses
      // internally
      const customMatcher = (extra: object): Matcher => ({
        Matching: class extends MatcherBaseClass {
          match({ password: given }: { password: string }) {
            return given === 'foobar'
              ? [
                  {
                    pattern: 'wordSequence',
                    i: 0,
                    j: 5,
                    token: 'foobar',
                    words: ['foo', 'bar'],
                    wordCount: 2,
                    separators: [''],
                    dictionaryName: 'custom',
                    ascending: true,
                    order: 'consecutive',
                    listSize: 10,
                    ...extra,
                  } as MatchExtended,
                ]
              : []
          }
        },
        feedback: () => ({ warning: null, suggestions: [] }),
        scoring: () => 0,
      })
      const guesses = (extra: object) =>
        new ZxcvbnFactory({}, { custom: customMatcher(extra) }).check('foobar')
          .guesses
      const plain = guesses({})
      expect(guesses({ baseGuesses: 100 })).toBe(plain)
      expect(guesses({ separatorVariations: 3 })).toBe(plain)
    })
  })

  describe('User Inputs', () => {
    const userInputs = ['Hans', 'Florian', 'Zimmer']

    it('should keep both readings of user inputs with spaces', () => {
      // the shortest words read "qux" + "zap fiz", the longest "qux zap" +
      // "fiz", the same words joined by spaces but different sequences
      const wordSequenceMatch = zxcvbn
        .check('qux zap fiz', ['qux zap', 'fiz', 'zap fiz', 'qux'])
        .sequence.find((match) => match.pattern === 'wordSequence')

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.words).toEqual(['qux zap', 'fiz'])
      }
    })

    it.each<[string, string[]]>([
      ['HansFlorianZimmer', ['hans', 'florian', 'zimmer']],
      ['hans.zimmer', ['hans', 'zimmer']],
      ['ZimmerHans', ['zimmer', 'hans']],
    ])('should detect %s as a user input sequence', (password, words) => {
      const result = zxcvbn.check(password, userInputs)

      const wordSequenceMatch = result.sequence.find(
        (match) => match.pattern === 'wordSequence',
      )

      expect(wordSequenceMatch).toBeDefined()
      if (wordSequenceMatch?.pattern === 'wordSequence') {
        expect(wordSequenceMatch.token).toBe(password)
        expect(wordSequenceMatch.words).toEqual(words)
        expect(wordSequenceMatch.dictionaryName).toBe('userInputs')
      }
      expect(result.feedback.warning).toBe(
        new Options().translations.warnings.userInputs,
      )
    })

    it.each<[string, string[]]>([
      ['Hans..Florian..Zimmer', ['..', '..']],
      ['Hans._Florian._Zimmer', ['._', '._']],
      ['HansZimmer', ['']],
      ['Hans.FlorianZimmer', ['.', '']],
      ['HansXZimmer', ['X']],
    ])(
      'should keep %s together and record its separators',
      (password, separators) => {
        const result = zxcvbn.check(password, userInputs)

        expect(result.sequence).toHaveLength(1)
        const [match] = result.sequence
        expect(match.pattern).toBe('wordSequence')
        if (match.pattern === 'wordSequence') {
          expect(match.separators).toEqual(separators)
        }
      },
    )

    it('should keep user input sequences at the lowest score with repeated separators', () => {
      const single = zxcvbn.check('Hans.Florian.Zimmer', userInputs)
      const repeated = zxcvbn.check('Hans..Florian..Zimmer', userInputs)

      expect(single.score).toBe(0)
      expect(repeated.score).toBe(0)
    })

    it('should charge more guesses when only some words are separated', () => {
      const guesses = (password: string) =>
        zxcvbn.check(password, userInputs).guesses

      expect(guesses('hans.florianzimmer')).toBeGreaterThan(
        guesses('hans.florian.zimmer'),
      )
      expect(guesses('hansflorian.zimmer')).toBeGreaterThan(
        guesses('hans.florian.zimmer'),
      )
    })

    it('should charge more guesses for an uppercase letter gap than for a separator', () => {
      const guesses = (password: string) =>
        zxcvbn.check(password, userInputs).guesses

      expect(guesses('hansXzimmer')).toBeGreaterThan(guesses('hans.zimmer'))
      expect(guesses('hansXflorian.zimmer')).toBeGreaterThan(
        guesses('hans.florian.zimmer'),
      )
    })

    it('should charge more guesses for a longer separator run', () => {
      const guesses = (password: string) =>
        zxcvbn.check(password, userInputs).guesses

      expect(guesses('hans.zimmer')).toBeGreaterThan(guesses('hanszimmer'))
      expect(guesses('hans..zimmer')).toBeGreaterThan(guesses('hans.zimmer'))
      expect(guesses('hans----------zimmer')).toBeGreaterThan(
        guesses('hans--zimmer'),
      )
    })

    it('should keep a cheap prefix when an expensive separator run follows', () => {
      const result = zxcvbn.check(
        `HansFlorianZimmer${'._'.repeat(12)}Hans`,
        userInputs,
      )

      expect(result.sequence[0].pattern).toBe('wordSequence')
      expect(result.sequence[0].token).toBe('HansFlorianZimmer')
      expect(result.score).toBeLessThan(4)
    })

    it('should charge more guesses for mixed separators', () => {
      const guesses = (password: string) =>
        zxcvbn.check(password, userInputs).guesses

      expect(guesses('Hans._Florian._Zimmer')).toBeGreaterThan(
        guesses('Hans..Florian..Zimmer'),
      )
      expect(guesses('Hans.Florian_Zimmer')).toBeGreaterThan(
        guesses('Hans.Florian..Zimmer'),
      )
    })

    it('should charge more guesses for uneven runs of the same separator', () => {
      const guesses = (password: string) =>
        zxcvbn.check(password, userInputs).guesses

      expect(guesses('Hans.Florian..Zimmer')).toBeGreaterThan(
        guesses('Hans.Florian.Zimmer'),
      )
      expect(guesses('Hans..Florian...Zimmer')).toBeGreaterThan(
        guesses('Hans...Florian...Zimmer'),
      )
    })

    it('should take the list size from the user inputs of the check', () => {
      const result = zxcvbn.check('HansFlorianZimmer', userInputs)

      expect(result.sequence[0]).toMatchObject({
        dictionaryName: 'userInputs',
        order: 'consecutive',
        listSize: userInputs.length,
      })
    })

    it('should not detect a sequence without user inputs', () => {
      const result = zxcvbn.check('HansFlorianZimmer')

      const wordSequenceMatch = result.sequence.find(
        (match) =>
          match.pattern === 'wordSequence' &&
          match.dictionaryName === 'userInputs',
      )

      expect(wordSequenceMatch).toBeUndefined()
    })
  })

  describe('Scoring and Feedback unit tests', () => {
    // matches without an order and list size, like those of a custom
    // matcher, are only charged for the orderings of their words
    it('scoring should charge the separator choice and run length', () => {
      const match = (separators: string[]) =>
        ({ pattern: 'wordSequence', wordCount: 2, separators }) as any

      expect(scoring(match(['']))).toBe(2)
      expect(scoring(match(['.']))).toBe(2 * WORD_SEQUENCE_SEPARATOR_CHARS.size)
      expect(scoring(match(['..']))).toBe(
        2 * WORD_SEQUENCE_SEPARATOR_CHARS.size * 2,
      )
      expect(scoring(match(['._']))).toBe(
        2 * WORD_SEQUENCE_SEPARATOR_CHARS.size ** 2,
      )
    })

    it('scoring should treat a missing separators field as concatenation', () => {
      expect(scoring({ pattern: 'wordSequence', wordCount: 2 } as any)).toBe(2)
    })

    it('scoring should charge an uppercase letter gap for the letter choice', () => {
      const match = (separators: string[]) =>
        ({ pattern: 'wordSequence', wordCount: 2, separators }) as any

      expect(scoring(match(['X']))).toBe(2 * 26)
    })

    describe('scoring with several gaps', () => {
      // 3! orderings * 2 for the length penalty
      const baseGuesses = 12
      const match = (separators: string[]) =>
        ({ pattern: 'wordSequence', wordCount: 3, separators }) as any

      it('should guess a separator shared by every gap once', () => {
        expect(scoring(match(['.', '.']))).toBe(
          baseGuesses * WORD_SEQUENCE_SEPARATOR_CHARS.size,
        )
        expect(scoring(match(['._', '._']))).toBe(
          baseGuesses * WORD_SEQUENCE_SEPARATOR_CHARS.size ** 2,
        )
      })

      it('should charge which gaps hold a separator', () => {
        expect(scoring(match(['.', '']))).toBe(
          baseGuesses * WORD_SEQUENCE_SEPARATOR_CHARS.size * 2 ** 2,
        )
        expect(scoring(match(['', '']))).toBe(baseGuesses)
      })

      it('should guess a character once when only its run length differs', () => {
        expect(scoring(match(['.', '..']))).toBe(
          baseGuesses * WORD_SEQUENCE_SEPARATOR_CHARS.size * 2,
        )
        expect(scoring(match(['..', '...']))).toBe(
          baseGuesses * WORD_SEQUENCE_SEPARATOR_CHARS.size * 2 * 3,
        )
      })

      it('should charge different separators per gap', () => {
        expect(scoring(match(['.', '_']))).toBe(
          baseGuesses * WORD_SEQUENCE_SEPARATOR_CHARS.size ** 2,
        )
        expect(scoring(match(['X', '.']))).toBe(
          baseGuesses * 26 * WORD_SEQUENCE_SEPARATOR_CHARS.size,
        )
      })
    })

    describe('scoring by the order of the list', () => {
      const match = (
        order: string,
        ascending: boolean,
        listSize = 20,
        wordCount = 3,
      ) =>
        ({
          pattern: 'wordSequence',
          wordCount,
          ascending,
          order,
          listSize,
          separators: Array(wordCount - 1).fill(''),
        }) as any

      it('should charge a run of neighbours for its start, length and direction', () => {
        expect(scoring(match('consecutive', true))).toBe(20 * 3)
        expect(scoring(match('consecutive', false))).toBe(20 * 3 * 2)
      })

      it('should charge sorted words as a pick of words in list order', () => {
        expect(scoring(match('sorted', true))).toBe(utils.nCk(22, 3))
        expect(scoring(match('sorted', false))).toBe(utils.nCk(22, 3) * 2)
      })

      it('should charge unordered words for each pick from the list', () => {
        expect(scoring(match('unordered', false))).toBe(20 ** 3)
      })

      it('should never charge an order more than a looser one', () => {
        // 2 * C(3, 2) sorted picks are more than the 2 ** 2 unordered ones
        expect(scoring(match('sorted', false, 2, 2))).toBe(2 ** 2)
        expect(scoring(match('consecutive', false, 2, 2))).toBe(2 ** 2)
      })

      it('should multiply the separators', () => {
        expect(
          scoring({ ...match('unordered', false), separators: ['.', '.'] }),
        ).toBe(20 ** 3 * WORD_SEQUENCE_SEPARATOR_CHARS.size)
      })
    })

    it('scoring should return 0 if pattern is not wordSequence', () => {
      expect(scoring({ pattern: 'dictionary' } as any)).toBe(0)
    })

    it('feedback should return null if pattern is not wordSequence', () => {
      const options = new Options()
      expect(feedback(options, { pattern: 'dictionary' } as any)).toBeNull()
    })

    it.each([
      ['consecutive', false, 'sequences'],
      ['sorted', true, 'sequences'],
      ['unordered', false, 'anotherWord'],
    ] as const)(
      'feedback should suggest %s sequences (ascending: %s) to avoid %s',
      (order, ascending, suggestion) => {
        const options = new Options()
        const match = {
          pattern: 'wordSequence',
          wordCount: 2,
          ascending,
          order,
        } as any
        const result = feedback(options, match)
        expect(result?.suggestions).toContain(
          options.translations.suggestions[suggestion],
        )
      },
    )

    it('feedback should return the user inputs warning for user input sequences', () => {
      const options = new Options()
      const match = {
        pattern: 'wordSequence',
        wordCount: 2,
        ascending: true,
        dictionaryName: 'userInputs',
      } as any
      const result = feedback(options, match)
      expect(result?.warning).toBe(options.translations.warnings.userInputs)
      expect(result?.suggestions).toEqual([
        options.translations.suggestions.useWords,
      ])
    })
  })
})
