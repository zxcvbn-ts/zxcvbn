import Scoring from '../../src/scoring/index.ts'
import Options from '../../src/Options.ts'

const getMatch = (
  i: number,
  j: number,
  guesses: number,
  pattern = 'dictionary',
) => ({
  i,
  j,
  token: 'x'.repeat(j - i + 1),
  pattern,
  guesses,
})
describe('scoring', () => {
  const zxcvbnOptions = new Options()
  const scoring = new Scoring(zxcvbnOptions)
  const excludeAdditive = true
  const password = '0123456789'

  describe('returns one bruteforce match given an empty match sequence:', () => {
    const result = scoring.mostGuessableMatchSequence(password, [])
    const firstSequence = result.sequence[0]

    it('result.length == 1', () => {
      expect(result.sequence.length).toEqual(1)
    })

    it("match.pattern == 'bruteforce'", () => {
      expect(firstSequence.pattern).toEqual('bruteforce')
    })

    it(`match.token == ${password}`, () => {
      expect(firstSequence.token).toEqual(password)
    })

    it(`[i, j] == [${firstSequence.i}, ${firstSequence.j}]`, () => {
      expect([firstSequence.i, firstSequence.j]).toEqual([0, 9])
    })
  })

  describe('returns match + bruteforce when match covers a prefix of password:', () => {
    const matches = [getMatch(0, 5, 1)]
    const firstMatch = matches[0]
    const result = scoring.mostGuessableMatchSequence(
      password,
      matches,
      excludeAdditive,
    )
    const secondSequence = result.sequence[1]

    it('result.match.sequence.length == 2', () => {
      expect(result.sequence.length).toEqual(2)
    })

    it('first match is the provided match object', () => {
      expect(result.sequence[0]).toEqual(firstMatch)
    })

    it('second match is bruteforce', () => {
      expect(secondSequence.pattern).toEqual('bruteforce')
    })

    it('second match covers full suffix after first match', () => {
      expect([secondSequence.i, secondSequence.j]).toEqual([6, 9])
    })
  })

  describe('returns bruteforce + match when match covers a suffix:', () => {
    const matches = [getMatch(3, 9, 1)]
    const firstMatch = matches[0]
    const result = scoring.mostGuessableMatchSequence(
      password,
      matches,
      excludeAdditive,
    )
    const firstSequence = result.sequence[0]

    it('result.match.sequence.length == 2', () => {
      expect(result.sequence.length).toEqual(2)
    })

    it('first match is bruteforce', () => {
      expect(firstSequence.pattern).toEqual('bruteforce')
    })

    it('first match covers full prefix before second match', () => {
      expect([firstSequence.i, firstSequence.j]).toEqual([0, 2])
    })

    it('second match is the provided match object', () => {
      expect(result.sequence[1]).toEqual(firstMatch)
    })
  })

  describe('returns bruteforce + match + bruteforce when match covers an infix:', () => {
    const matches = [getMatch(1, 8, 1)]
    const result = scoring.mostGuessableMatchSequence(
      password,
      matches,
      excludeAdditive,
    )
    const firstSequence = result.sequence[0]
    const thirdSequence = result.sequence[2]

    it('irst match is bruteforce', () => {
      expect(firstSequence.pattern).toEqual('bruteforce')
    })

    it('third match is bruteforce', () => {
      expect(thirdSequence.pattern).toEqual('bruteforce')
    })

    it('first match covers full prefix before second match', () => {
      expect([firstSequence.i, firstSequence.j]).toEqual([0, 0])
    })

    it('third match covers full suffix after second match', () => {
      expect([thirdSequence.i, thirdSequence.j]).toEqual([9, 9])
    })
  })

  describe('chooses lower-guesses match given two matches of the same span:', () => {
    const matches = [getMatch(0, 9, 1), getMatch(0, 9, 2)]
    const firstMatch = matches[0]
    const secondMatch = matches[1]
    let result = scoring.mostGuessableMatchSequence(
      password,
      matches,
      excludeAdditive,
    )

    it('result.length == 1', () => {
      expect(result.sequence.length).toEqual(1)
    })

    // TODO make this better `it` will be triggered after
    //  `firstMatch.guesses = 3` and will fail because of it
    const backupFirstMatch = JSON.parse(JSON.stringify(firstMatch))
    const backupSequence = JSON.parse(JSON.stringify(result.sequence[0]))
    it('result.sequence[0] == m0', () => {
      expect(backupSequence).toEqual(backupFirstMatch)
    })

    firstMatch.guesses = 3
    result = scoring.mostGuessableMatchSequence(
      password,
      matches,
      excludeAdditive,
    )

    it('result.sequence[0] == m1', () => {
      expect(result.sequence[0]).toEqual(secondMatch)
    })
  })

  describe('covers correctly', () => {
    const matches = [getMatch(0, 9, 3), getMatch(0, 3, 2), getMatch(4, 9, 1)]
    const firstMatch = matches[0]
    const secondMatch = matches[1]
    const thirdMatch = matches[2]

    describe('when m0 covers m1 and m2, choose [m0] when m0 < m1 * m2 * fact(2):', () => {
      const result = scoring.mostGuessableMatchSequence(
        password,
        matches,
        excludeAdditive,
      )
      it('total guesses == 3', () => {
        expect(result.guesses).toEqual(3)
      })

      it('sequence is [m0]', () => {
        expect(result.sequence).toEqual([firstMatch])
      })
    })

    describe('when m0 covers m1 and m2, choose [m1, m2] when m0 > m1 * m2 * fact(2):', () => {
      firstMatch.guesses = 5
      const result = scoring.mostGuessableMatchSequence(
        password,
        matches,
        excludeAdditive,
      )
      it('total guesses == 4', () => {
        expect(result.guesses).toEqual(4)
      })

      it('sequence is [m1, m2]', () => {
        expect(result.sequence).toEqual([secondMatch, thirdMatch])
      })
    })
  })

  describe('extended tests:', () => {
    it('handles empty password', () => {
      const result = scoring.mostGuessableMatchSequence('', [])
      expect(result.guesses).toEqual(1)
      expect(result.sequence).toEqual([])
    })

    it('applies additive penalty when excludeAdditive is false (default)', () => {
      const passwordLocal = 'password'
      // Single match covering everything
      const matches = [getMatch(0, 7, 100)]
      const result = scoring.mostGuessableMatchSequence(passwordLocal, matches)
      // totalGuesses = sequenceLength! * Product(guesses) + D^(sequenceLength - 1)
      // for sequenceLength 1: 1! * 100 + 10000^0 = 100 + 1 = 101
      expect(result.guesses).toEqual(101)
    })

    it('does not apply additive penalty when excludeAdditive is true', () => {
      const passwordLocal = 'password'
      const matches = [getMatch(0, 7, 100)]
      const result = scoring.mostGuessableMatchSequence(
        passwordLocal,
        matches,
        true,
      )
      // totalGuesses = sequenceLength! * Product(guesses) = 1! * 100 = 100
      expect(result.guesses).toEqual(100)
    })

    it('handles multiple matches in a sequence with additive penalty', () => {
      const passwordLocal = 'password'
      // Two matches: [0,3] and [4,7]
      const matches = [getMatch(0, 3, 10), getMatch(4, 7, 10)]
      const result = scoring.mostGuessableMatchSequence(passwordLocal, matches)
      // sequenceLength = 2
      // guessesProduct = 10 * 10 = 100
      // the penalty per extra match is capped at the geometric mean of the
      // match guesses, 100^(1/2) = 10, instead of 10000
      // totalGuesses = 2! * 100 + 10^(2-1) = 2 * 100 + 10 = 210
      expect(result.guesses).toEqual(210)
    })

    it('charges the full additive penalty for expensive matches', () => {
      // long enough that bruteforce (10^20) can't compete
      const passwordLocal = 'passwordpasswordpass'
      const matches = [getMatch(0, 9, 100000), getMatch(10, 19, 100000)]
      const result = scoring.mostGuessableMatchSequence(passwordLocal, matches)
      // guessesProduct = 10^10, its geometric mean 10^5 is above 10000
      // totalGuesses = 2! * 10^10 + 10000^(2-1)
      expect(result.guesses).toEqual(2 * 10 ** 10 + 10000)
    })

    it('raises the geometric mean to the power sequenceLength - 1', () => {
      const passwordLocal = 'password'
      const matches = [
        getMatch(0, 2, 10),
        getMatch(3, 5, 10),
        getMatch(6, 7, 10),
      ]
      const result = scoring.mostGuessableMatchSequence(passwordLocal, matches)
      // sequenceLength = 3
      // guessesProduct = 10 * 10 * 10 = 1000, its geometric mean is 10
      // totalGuesses = 3! * 1000 + 10^(3-1) = 6000 + 100 = 6100
      expect(result.guesses).toEqual(6100)
    })

    it('only caps the additive penalty once the geometric mean reaches 10000', () => {
      // long enough that bruteforce (10^10) can't compete
      const passwordLocal = 'passwordpa'
      const matches = [getMatch(0, 4, 1000), getMatch(5, 9, 1000)]
      const result = scoring.mostGuessableMatchSequence(passwordLocal, matches)
      // guessesProduct = 10^6 is above 10000^(2-1) but below 10000^2,
      // its geometric mean 1000 is still below 10000
      // totalGuesses = 2! * 10^6 + 1000^(2-1) = 2000000 + 1000 = 2001000
      expect(result.guesses).toEqual(2001000)
    })

    it('sorts matches by starting index i for deterministic output', () => {
      const passwordLocal = 'abc'
      // Matches with same j but different i.
      // If we provide them out of order, they should be sorted.
      const m1 = getMatch(1, 2, 10)
      const m2 = getMatch(0, 2, 100)
      const result = scoring.mostGuessableMatchSequence(passwordLocal, [m1, m2])
      const resultReverse = scoring.mostGuessableMatchSequence(passwordLocal, [
        m2,
        m1,
      ])
      expect(result).toEqual(resultReverse)
    })

    it('avoids adjacent bruteforce matches', () => {
      const passwordLocal = 'abc'
      // We want to see if it ever produces [bruteforce(0,0), bruteforce(1,2)]
      // It should always prefer [bruteforce(0,2)]
      const result = scoring.mostGuessableMatchSequence(passwordLocal, [])
      expect(result.sequence.length).toEqual(1)
      expect(result.sequence[0].pattern).toEqual('bruteforce')
      expect(result.sequence[0].i).toEqual(0)
      expect(result.sequence[0].j).toEqual(2)
    })

    it('includes guessesLog10 in the result', () => {
      const passwordLocal = 'p'
      const result = scoring.mostGuessableMatchSequence(passwordLocal, [])
      expect(result.guessesLog10).toBeDefined()
      expect(result.guessesLog10).toBeCloseTo(Math.log10(result.guesses), 10)
    })

    it('chooses the best sequence length when multiple are possible', () => {
      // This tests the logic in unwind where it finds the sequenceLength with minimum totalGuesses
      const passwordLocal = 'abcd'
      // Suppose we have matches such that a sequence of length 1 and length 2 both cover the password.
      // m1: [0,3], guesses=1000
      // m2: [0,1], guesses=10
      // m3: [2,3], guesses=10
      // excludeAdditive = true to simplify math
      const m1 = getMatch(0, 3, 1000)
      const m2 = getMatch(0, 1, 10)
      const m3 = getMatch(2, 3, 10)

      const result = scoring.mostGuessableMatchSequence(
        passwordLocal,
        [m1, m2, m3],
        true,
      )

      // sequence length 1: totalGuesses = 1! * 1000 = 1000
      // sequence length 2: totalGuesses = 2! * (10 * 10) = 2 * 100 = 200
      // should choose length 2
      expect(result.sequence.length).toEqual(2)
      expect(result.guesses).toEqual(200)
      expect(result.sequence).toEqual([m2, m3])
    })

    it('returns one bruteforce match when its guesses are capped at Number.MAX_VALUE', () => {
      // 10 ** 400 overflows to Infinity, so bruteforce scoring caps it at
      // Number.MAX_VALUE, and MAX_VALUE + 1 for the length penalty is still MAX_VALUE
      const passwordLocal = 'x'.repeat(400)
      const result = scoring.mostGuessableMatchSequence(passwordLocal, [])

      expect(result.sequence.length).toEqual(1)
      expect(result.sequence[0].pattern).toEqual('bruteforce')
      expect([result.sequence[0].i, result.sequence[0].j]).toEqual([0, 399])
      expect(result.guesses).toEqual(Number.MAX_VALUE)
    })

    it('counts an emoji as one character in a bruteforce match', () => {
      const passwordLocal = '😀😀'
      const match = { ...getMatch(0, 1, 1), token: '😀' }
      const result = scoring.mostGuessableMatchSequence(
        passwordLocal,
        [match],
        excludeAdditive,
      )

      // 2! * (1 * 11), a single character bruteforce match is
      // MIN_SUBMATCH_GUESSES_SINGLE_CHAR + 1
      expect(result.guesses).toEqual(22)
      expect(result.sequence[1]).toMatchObject({
        pattern: 'bruteforce',
        token: '😀',
        i: 2,
        j: 3,
      })
    })

    it('counts both characters of a bruteforce match starting inside an emoji', () => {
      const passwordLocal = '😀😀'
      const match = { ...getMatch(0, 0, 1), token: '\ud83d' }
      const result = scoring.mostGuessableMatchSequence(
        passwordLocal,
        [match],
        excludeAdditive,
      )

      // the bruteforce match [1, 3] is a lone surrogate plus an emoji, 2 characters:
      // 2! * (1 * 10 ** 2) = 200 loses against one bruteforce match of 10 ** 2
      expect(result.guesses).toEqual(100)
      expect(result.sequence).toHaveLength(1)
      expect(result.sequence[0].pattern).toEqual('bruteforce')
    })
  })
})
