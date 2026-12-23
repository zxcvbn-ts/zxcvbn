import { bandedDistance } from '../../src/utils/bandedDistance'

// the whole levenshtein table, to compare with
const fullDistance = (word: string[], entry: string[]) => {
  let previous = Array.from({ length: word.length + 1 }, (_, index) => index)
  entry.forEach((character, row) => {
    const current = [row + 1]
    word.forEach((wordCharacter, column) => {
      current.push(
        Math.min(
          previous[column + 1] + 1,
          current[column] + 1,
          previous[column] + (character === wordCharacter ? 0 : 1),
        ),
      )
    })
    previous = current
  })
  return previous[word.length]
}

const distanceOf = (word: string, entry: string, maxDistance: number) =>
  bandedDistance(Array.from(word), entry, Array.from(entry).length, maxDistance)

describe('bandedDistance', () => {
  it.each([
    ['password', 'password', 2, 0],
    ['pasword', 'password', 2, 1],
    ['passowrd', 'password', 2, 2],
    ['passowrd', 'password', 1, Infinity],
    ['abc', 'xyz', 3, 3],
    ['abc', 'xyz', 2, Infinity],
    ['', '', 2, 0],
    ['', '😀', 1, 1],
    ['abc', '😀abc', 1, 1],
    ['abc', 'xyz', 0, Infinity],
    ['ab', '', 2, 2],
    ['', 'abc', 2, Infinity],
  ])(
    'finds %s and %s %s apart at most: %s',
    (word, entry, maxDistance, expected) => {
      expect(distanceOf(word, entry, maxDistance)).toBe(expected)
    },
  )

  it('counts a character outside the BMP as one character', () => {
    expect(distanceOf('pass😀word', 'password', 1)).toBe(1)
    expect(distanceOf('😀😀', '😀', 1)).toBe(1)
  })

  it('rounds a fractional maxDistance down', () => {
    expect(distanceOf('passowrd', 'password', 2.9)).toBe(2)
    expect(distanceOf('passowrd', 'password', 1.9)).toBe(Infinity)
  })

  it('finds no distance within a NaN maxDistance', () => {
    // fill the reused rows first, a NaN mustn't return what's left in them
    expect(distanceOf('abc', 'abd', 2)).toBe(1)
    expect(distanceOf('abc', 'abd', NaN)).toBe(Infinity)
    expect(distanceOf('abc', 'abc', NaN)).toBe(Infinity)
  })

  it('returns Infinity once a whole row is above maxDistance', () => {
    // the first two rows are already 2 edits away, the rest can't come closer
    expect(distanceOf('ab' + 'c'.repeat(20), 'xy' + 'c'.repeat(20), 1)).toBe(
      Infinity,
    )
    // and a row that comes back within it isn't cut off
    expect(distanceOf('xbcdef', 'abcdef', 1)).toBe(1)
  })

  it('finds any distance with an infinite maxDistance', () => {
    expect(distanceOf('abcdefgh', 'zyxwvuts', Infinity)).toBe(8)
  })

  it('keeps no state between calls', () => {
    // a long call grows the reused rows and fills them, a short one after it
    // mustn't read what it left
    expect(distanceOf('a'.repeat(200), 'b'.repeat(200), Infinity)).toBe(200)
    expect(distanceOf('abc', 'abd', 1)).toBe(1)
    expect(distanceOf('abc', 'abc', 0)).toBe(0)
  })

  it('agrees with the whole table for random strings', () => {
    // seeded, so a failure can be reproduced
    let seed = 20261218
    const random = (max: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
      return Math.floor((seed / 0x80000000) * max)
    }
    // few characters, so many strings are close to each other
    const characters = ['a', 'b', '1', '!', '😀']
    const randomString = () =>
      Array.from({ length: random(10) }, () => characters[random(5)])
    const maxDistances = [0, 1, 1.5, 2, 3, 4, Infinity]

    const differences = []
    let within = 0
    for (let check = 0; check < 5000; check += 1) {
      const word = randomString()
      const entry = randomString()
      const maxDistance = maxDistances[random(maxDistances.length)]
      const distance = fullDistance(word, entry)
      const expected = distance <= maxDistance ? distance : Infinity
      if (expected !== Infinity) {
        within += 1
      }
      const result = bandedDistance(
        word,
        entry.join(''),
        entry.length,
        maxDistance,
      )
      if (result !== expected) {
        differences.push({ word, entry, maxDistance, expected, result })
      }
    }
    expect(differences).toEqual([])
    // make sure plenty were within the distance and plenty weren't
    expect(within).toBeGreaterThan(1000)
    expect(within).toBeLessThan(4000)
  })
})
