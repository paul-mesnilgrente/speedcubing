# Translations

Each file here is one language. To add one, copy `en.json` to `xx.json` (`de.json`, `pt-BR.json`...),
translate the values, and put the language's own name in `language`. It then appears in the
settings by itself, and browsers set to that language get it by default.

- Keep what is between `{{` and `}}` as it is.
- Keys ending in `_zero`, `_one`, `_other` are plural forms. Use the ones your language has:
  `_few` and `_many` also work. `_zero` is optional.

`npm test` lists missing or unknown keys.
