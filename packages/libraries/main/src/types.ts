import Options from './Options'
import { PasswordChanges } from './matcher/dictionary/variants/matching/unmunger/getCleanPasswords'
import Matching from './Matching'
import { DictionaryReturn } from './matcher/dictionary/scoring'
import { REGEXEN } from './data/const'
import l33tTableDefault from './data/l33tTable'
import translationKeys from './data/translationKeys'
import WordIndex from './matcher/dictionary/WordIndex'

export type PluralizationFunction = (value: number) => string

export interface TranslationKeys {
  warnings: {
    [key in keyof typeof translationKeys.warnings]: string
  }
  suggestions: {
    [key in keyof typeof translationKeys.suggestions]: string
  }
  timeEstimation: {
    [key in keyof typeof translationKeys.timeEstimation]: key extends
      | 'ltSecond'
      | 'second'
      | 'minute'
      | 'hour'
      | 'day'
      | 'month'
      | 'year'
      | 'centuries'
      ? string
      : string | PluralizationFunction
  }
}
export type L33tTableDefault = typeof l33tTableDefault

export type LooseObject = Record<string, any>

export type Pattern =
  | 'dictionary'
  | 'spatial'
  | 'repeat'
  | 'sequence'
  | 'wordSequence'
  | 'regex'
  | 'date'
  | 'bruteforce'
  | 'separator'
  | string

export type DictionaryNames =
  | 'passwords'
  | 'commonWords'
  | 'firstnames'
  | 'lastnames'
  | 'wikipedia'
  | 'userInputs'

export interface Match {
  /**
   * @description The name of the matcher
   */
  pattern: Pattern
  /**
   * @description The start index of the token found in the password
   */
  i: number
  /**
   @description The end index of the token found in the password
   */
  j: number
  /**
   * @description The token found in the password
   */
  token: string
  [key: string]: any
}

export interface DictionaryMatch extends Match {
  pattern: 'dictionary'
  matchedWord: string
  rank: number
  dictionaryName: DictionaryNames | string
  reversed: boolean
  l33t: boolean
}

export interface L33tMatch extends DictionaryMatch {
  subs: PasswordChanges[]
  subDisplay: string
}

export interface SpatialMatch extends Match {
  pattern: 'spatial'
  graph: string
  turns: number
  shiftedCount: number
}

export interface RepeatMatch extends Match {
  pattern: 'repeat'
  baseToken: string | string[]
  baseGuesses: number
  repeatCount: number
}

export interface SequenceMatch extends Match {
  pattern: 'sequence'
  sequenceName: string
  sequenceSpace: number
  ascending: boolean
}

export interface RegexMatch extends Match {
  pattern: 'regex'
  regexName: keyof typeof REGEXEN
  regexMatch: string[]
}

export interface DateMatch extends Match {
  pattern: 'date'
  separator: string
  year: number
  month: number
  day: number
}
export interface BruteForceMatch extends Match {
  pattern: 'bruteforce'
}

export interface SeparatorMatch extends Match {
  pattern: 'separator'
}

export interface WordSequenceMatch extends Match {
  pattern: 'wordSequence'
  words: string[]
  wordCount: number
  dictionaryName: string
  ascending: boolean
  /**
   * @description How the words follow the order of their list: as neighbours (`consecutive`, like oneTwoThree), in order but with gaps (`sorted`, like oneThreeSeven) or in no order (`unordered`, like sevenTwoNine). For an ordered sequence, `ascending` tells which way it goes
   */
  order: WordSequenceOrder
  /**
   * @description The number of words in the list the sequence is from
   */
  listSize: number
  /**
   * @description The text between each pair of consecutive words: separators, an uppercase letter, or an empty string when they are concatenated
   */
  separators: string[]
}

export type WordSequenceOrder = 'consecutive' | 'sorted' | 'unordered'

export type MatchExtended =
  | DictionaryMatch
  | L33tMatch
  | SpatialMatch
  | RepeatMatch
  | SequenceMatch
  | WordSequenceMatch
  | RegexMatch
  | DateMatch
  | BruteForceMatch
  | SeparatorMatch
  | Match

export interface Estimate {
  guesses: number
  guessesLog10: number
  baseGuesses?: number
  uppercaseVariations?: number
  l33tVariations?: number
  levenshteinVariations?: number
}

export type MatchEstimated = MatchExtended & Estimate

export interface CrackTime {
  base: number | null
  seconds: number
  display: string
}

export interface CrackTimes {
  onlineThrottlingXPerHour: CrackTime
  onlineNoThrottlingXPerSecond: CrackTime
  offlineSlowHashingXPerSecond: CrackTime
  offlineFastHashingXPerSecond: CrackTime
}

export interface CrackTimesSeconds {
  onlineThrottlingXPerHour: number
  onlineNoThrottlingXPerSecond: number
  offlineSlowHashingXPerSecond: number
  offlineFastHashingXPerSecond: number
}

export interface FeedbackType {
  warning: string | null
  suggestions: string[]
}

export type OptionsL33tTable = L33tTableDefault | Record<string, string[]>

export type OptionsDictionary = Record<string, (string | number)[]>

export type OptionsGraphEntry = Record<string, (string | null)[]>

export type OptionsGraph = Record<string, OptionsGraphEntry>

export interface TimeEstimationValues {
  scoring: {
    0: number
    1: number
    2: number
    3: number
  }
  attackTime: {
    onlineThrottlingXPerHour: number
    onlineNoThrottlingXPerSecond: number
    offlineSlowHashingXPerSecond: number
    offlineFastHashingXPerSecond: number
  }
}

export interface OptionsType {
  /**
   * @description Defines an object with a key value match to translate the feedback given by this library. The default values are plain keys so that you can use your own i18n library. Already implemented language can be found with something like @zxcvbn-ts/language-en.
   */
  translations?: TranslationKeys
  /**
   * @description Defines keyboard layouts as an object which are used to find sequences. Already implemented layouts can be found in @zxcvbn-ts/language-common
   */
  graphs?: OptionsGraph
  /**
   * @description Define an object with l33t substitutions. For example that an "a" can be exchanged with a "4" or a "@".
   */
  l33tTable?: OptionsL33tTable
  /**
   * @description Define dictionary that should be used to check against. The matcher will search the dictionaries for similar password with l33t speak and reversed words. The recommended sets are found in @zxcvbn-ts/language-common and @zxcvbn-ts/language-en.
   */
  dictionary?: OptionsDictionary
  /**
   * @description Defines if the levenshtein algorithm should be used. This will be only used on the complete password and not on parts of it. The guess estimate accounts for both the dictionary word's rank and the required edits. This will decrease the calcTime a bit but will significantly improve the password check. The recommended sets are found in @zxcvbn-ts/language-common and @zxcvbn-ts/language-en.
   * @default false
   */
  useLevenshteinDistance?: boolean
  /**
   * @description Defines how many characters can be different to match a dictionary word with the levenshtein algorithm, whatever the length of the password. An emoji counts as one character.
   * @default 2
   */
  levenshteinThreshold?: number
  /**
   * @description Only used together with `useLevenshteinDistance`: the l33t matcher checks the password with every possible substitution made for a close dictionary entry, and this caps how many of those fully substituted passwords are checked, as each costs a levenshtein search. The l33t matches without levenshtein are found by walking the dictionaries and don't depend on it.
   * @default 100
   */
  l33tMaxSubstitutions?: number
  /**
   * @description Defines how many character of the password are checked. A password longer than the default are considered strong anyway, but it can be increased as pleased. Be aware that this could open some attack vectors.
   * @default 256
   */
  maxLength?: number
  /**
   * @description Define the values to calculate the scoring and attack times. DO NOT CHANGE unless you know what you are doing. The default values are just fine as long as you are using a strong, slow hash function. Can be adjusted to account for increasingly powerful attacker hardware.
   */
  timeEstimationValues?: TimeEstimationValues
}

export type DefaultFeedbackFunction = (
  options: Options,
  match: MatchEstimated,
  isSoleMatch?: boolean,
) => FeedbackType | null

export type DefaultScoringFunction = (
  match: MatchExtended | MatchEstimated,
  options: Options,
) => number | DictionaryReturn

/**
 * @deprecated The dictionaries are matched with `Options.wordIndex`, this is only built when read and will be removed in the next major version.
 */
export type RankedDictionary = Record<string, number>

/**
 * @deprecated The dictionaries are matched with `Options.wordIndex`, this is only built when read and will be removed in the next major version.
 */
export type RankedDictionaries = Record<string, Record<string, number>>

/**
 * @deprecated Not used anymore, will be removed in the next major version.
 */
export interface Optimal {
  bestMatches: Record<string, MatchEstimated>[]
  guessesProduct: Record<string, number>[]
  totalGuesses: Record<string, number>[]
}

export interface UserInputsOptions {
  /**
   * @description The user inputs as the dictionary userInputs. Optional until
   * the next major version, so objects built by hand without it stay valid,
   * the matching then builds it from rankedDictionary.
   */
  wordIndex?: WordIndex
  /**
   * @deprecated Use `wordIndex`. Only built when read, will be removed in the next major version.
   */
  readonly rankedDictionary: Record<string, number>
  /**
   * @deprecated Only built when read, will be removed in the next major version.
   */
  readonly rankedDictionaryMaxWordSize: number
}
export interface MatchOptions {
  password: string
  /**
   * @description This is the original Matcher so that one can use other matchers to define a baseGuess. An usage example is the repeat matcher
   */
  omniMatch: Matching
  userInputsOptions?: UserInputsOptions
  /**
   * @description Only given to the wordSequence matcher, which runs after every other matcher: a copy of their matches
   */
  matches?: readonly MatchExtended[]
}

export abstract class MatcherBaseClass {
  constructor(protected options: Options) {}

  abstract match(
    matchOptions: MatchOptions,
  ): MatchExtended[] | Promise<MatchExtended[]>
}

export type MatcherConstructor<T extends MatcherBaseClass = MatcherBaseClass> =
  new (options: Options) => T

export interface Matcher {
  feedback: DefaultFeedbackFunction
  scoring: DefaultScoringFunction
  Matching: MatcherConstructor
}

export type Matchers = Record<string, Matcher>

export type Score = 0 | 1 | 2 | 3 | 4

export interface DictionaryScoringExtras {
  baseGuesses: number
  uppercaseVariations: number
  l33tVariations: number
  // only for a match with levenshteinDistanceEntry
  levenshteinVariations?: number
}

export interface ZxcvbnResult {
  feedback: FeedbackType
  crackTimes: CrackTimes
  score: Score
  password: string
  guesses: number
  guessesLog10: number
  sequence: MatchExtended[]
  calcTime: number
}
