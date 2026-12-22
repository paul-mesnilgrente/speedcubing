# Translations

Each file here is one language. To add one, copy `en.json` to `xx.json` (`de.json`, `pt-BR.json`...),
translate the values, and put the language's own name in `language`. It then appears in the
settings by itself, and browsers set to that language get it by default.

- Keep what is between `{{` and `}}` as it is.
- Keys ending in `_zero`, `_one`, `_other` are plural forms. Use the ones your language has:
  `_few` and `_many` also work. `_zero` is optional.

The lessons have their own file, `src/courses/text/xx.json`. It is optional: until it exists, they
show in English. Moves are written between backticks and must stay as they are.

`npm test` lists missing or unknown keys.
