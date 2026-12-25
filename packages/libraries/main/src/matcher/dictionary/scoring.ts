import uppercaseVariant from './variants/scoring/uppercase'
import l33tVariant from './variants/scoring/l33t'
import {
  DictionaryScoringExtras,
  MatchEstimated,
  MatchExtended,
} from '../../types'
import { isDictionaryNamed } from '../../utils/helper'
import { getLevenshteinVariations } from '../../utils/levenshtein'

export interface DictionaryReturn extends DictionaryScoringExtras {
  calculation: number
}

export default ({
  rank,
  reversed,
  l33t,
  subs,
  token,
  dictionaryName,
  matchedWord,
  levenshteinDistanceEntry,
  levenshteinVariations: cachedVariations,
}: MatchExtended | MatchEstimated): DictionaryReturn => {
  const baseGuesses = rank // keep these as properties for display purposes
  const uppercaseVariations = uppercaseVariant(token)
  const l33tVariations = l33tVariant({ l33t, subs, token })
  const reversedVariations = (reversed && 2) || 1
  // Reuse the variation count from dictionary matching when available.
  const levenshteinVariations =
    levenshteinDistanceEntry === undefined
      ? undefined
      : (cachedVariations ??
        getLevenshteinVariations(matchedWord, levenshteinDistanceEntry))
  let calculation
  if (isDictionaryNamed(dictionaryName, 'diceware')) {
    // diceware dictionaries are special, so we get a simple scoring of 1/2 of 6^5 (6 digits on 5 dice)
    // to get fix entropy of ~12.9 bits for every entry https://en.wikipedia.org/wiki/Diceware#:~:text=The%20level%20of,bits
    calculation = 6 ** 5 / 2
  } else {
    calculation =
      baseGuesses * uppercaseVariations * l33tVariations * reversedVariations
  }
  if (levenshteinVariations === undefined) {
    return {
      baseGuesses,
      uppercaseVariations,
      l33tVariations,
      calculation,
    }
  }
  return {
    baseGuesses,
    uppercaseVariations,
    l33tVariations,
    levenshteinVariations,
    calculation: calculation * levenshteinVariations,
  }
}
