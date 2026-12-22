import Options from '../../Options.ts'
import { MatchEstimated } from '../../types.ts'

export default (options: Options, match: MatchEstimated) => {
  if (match.pattern !== 'wordSequence') {
    return null
  }

  if (match.dictionaryName === 'userInputs') {
    return {
      warning: options.translations.warnings.userInputs,
      suggestions: [options.translations.suggestions.useWords],
    }
  }

  let warning = null
  const suggestions: string[] = []

  // Warning for common word sequences
  if (match.wordCount >= 3) {
    warning = options.translations.warnings.sequences
  }

  // Words in the order of their list, either way, are a sequence. Words
  // picked in no order are only as strong as the list is long.
  if (match.order !== 'unordered') {
    suggestions.push(options.translations.suggestions.sequences)
  } else {
    suggestions.push(options.translations.suggestions.anotherWord)
  }

  if (match.wordCount > 2) {
    suggestions.push(options.translations.suggestions.useWords)
  }

  return {
    warning,
    suggestions,
  }
}
