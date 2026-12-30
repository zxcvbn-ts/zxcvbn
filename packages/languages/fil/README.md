# @zxcvbn-ts/language-fil

[![npm](https://badgen.net/npm/v/@zxcvbn-ts/language-fil)](https://www.npmjs.com/package/@zxcvbn-ts/language-fil)
[![bundle size](https://badgen.net/bundlephobia/minzip/@zxcvbn-ts/language-fil)](https://bundlephobia.com/package/@zxcvbn-ts/language-fil)
[![license](https://badgen.net/npm/license/@zxcvbn-ts/language-fil)](https://github.com/zxcvbn-ts/zxcvbn/blob/master/LICENSE.txt)

Filipino dictionaries and feedback translations for [zxcvbn-ts](https://github.com/zxcvbn-ts/zxcvbn), a realistic password strength estimator.

📖 **[Documentation](https://zxcvbn-ts.github.io/zxcvbn/)** · [Languages guide](https://zxcvbn-ts.github.io/zxcvbn/guide/languages/) · [Demo](https://zxcvbn-ts.github.io/zxcvbn/demo/)

## What's included

- `dictionary`: `commonWords-fil`, `firstnames-fil`, `lastnames-fil`, `passwords-fil`, word sequence lists. Passwords built from these words are recognized and get a lower score.
- `translations`: the warnings and suggestions returned in `result.feedback`, in Filipino.

Use it together with [`@zxcvbn-ts/language-common`](https://www.npmjs.com/package/@zxcvbn-ts/language-common), which provides the common password list and the keyboard adjacency graphs. You can combine several language packages by spreading more dictionaries into `dictionary`.

## Installation

```sh
# npm
npm install @zxcvbn-ts/core @zxcvbn-ts/language-common @zxcvbn-ts/language-fil
# yarn
yarn add @zxcvbn-ts/core @zxcvbn-ts/language-common @zxcvbn-ts/language-fil
# pnpm
pnpm add @zxcvbn-ts/core @zxcvbn-ts/language-common @zxcvbn-ts/language-fil
```

## Usage

```js
import { ZxcvbnFactory } from '@zxcvbn-ts/core'
import * as zxcvbnCommonPackage from '@zxcvbn-ts/language-common'
import * as zxcvbnFilPackage from '@zxcvbn-ts/language-fil'

const options = {
  translations: zxcvbnFilPackage.translations,
  graphs: zxcvbnCommonPackage.adjacencyGraphs,
  dictionary: {
    ...zxcvbnCommonPackage.dictionary,
    ...zxcvbnFilPackage.dictionary,
  },
}
const zxcvbn = new ZxcvbnFactory(options)

const result = zxcvbn.check('somePassword')
console.log(result.score) // 0 (weak) to 4 (strong)
console.log(result.feedback) // { warning, suggestions } in Filipino
```

The dictionaries are fairly large. To keep them out of your main bundle, see [lazy loading](https://zxcvbn-ts.github.io/zxcvbn/guide/lazy-loading/).

## Sources

- `commonWords`, `firstnames`, `lastnames` and `passwords` are generated from [filipino-password-words](https://github.com/midnightcake/filipino-password-words) (MIT). A Filipino speaker collected sample passwords modeled on patterns seen in password leaks. They were reduced to base words and phrases, then extended with the help of AI assistants. `passwords` contains common phrases, slang and profanity.
- `commonWords` also covers some widely used Cebuano, Ilocano, Hiligaynon, Bikol, Waray and Kapampangan words, because Filipinos often use them in passwords.
- `wordSequences` contains manually curated Filipino sequences for numbers, weekdays, months, seasons, colors, directions, sizes and zodiac signs.
