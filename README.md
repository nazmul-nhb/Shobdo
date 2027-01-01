# Shobdo — Bengali Dictionaries and Data

![Project Shobdo Banner](assets/banner.png)

This repository brings together Bengali dictionary data and offline MDict editions. It currently includes the ProjectShobdo lexical corpus, the BD Lexicon corpus, and three Bangla Academy dictionaries distributed through Accessible Dictionary. More Bengali dictionary collections may be added over time.

> [!NOTE]
> This repository is an actively developed fork of [ProjectShobdo](https://inanxr.github.io/ProjectShobdo/), maintained by **Nazmul Hassan**.

## Dictionary collections

### ProjectShobdo

The ProjectShobdo corpus is maintained in [`data/dictionary.json`](data/dictionary.json). It contains Bengali headwords with pronunciations, parts of speech, meanings, English translations, examples, and etymology.

| Format | Path | Use |
| --- | --- | --- |
| MDict | [`dist/mdx/Shobdo/Shobdo Bangla Dictionary.mdx`](dist/mdx/Shobdo/Shobdo%20Bangla%20Dictionary.mdx) | Offline dictionary apps |
| JSON | [`dist/json/dictionary.min.json`](dist/json/dictionary.min.json) | Web apps, APIs, and data tools |
| CSV | [`dist/csv/dictionary.csv`](dist/csv/dictionary.csv) | Spreadsheets and analysis |
| SQL | [`dist/sql/dictionary.sql`](dist/sql/dictionary.sql) | Local databases |
| XML | [`dist/xml/dictionary.xml`](dist/xml/dictionary.xml) | Linguistic and corpus workflows |

### Bangla Academy dictionaries

The Bangla Academy collection was gathered from [Accessible Dictionary](https://accessibledictionary.gov.bd/), which presents three Bangla Academy dictionaries. The site is a YPSA ICT and Resource Center on Disability (IRCD) project supported by a2i. The collected word entries are in `data/scraped/` as JSON, with both plain-text `definition` and source `html` fields. The MDX builder combines numbered homonyms into sense tabs and adds MDict links for comma-separated headword variants. Keep `academy.css`, `academy.js`, and `SolaimanLipi.ttf` beside the MDX files.

| Dictionary | MDict file |
| --- | --- |
| Bangla-Bangla | [`dist/mdx/BanglaAcademy/BA Bangla-Bangla Dictionary.mdx`](dist/mdx/BanglaAcademy/BA%20Bangla-Bangla%20Dictionary.mdx) |
| Bangla-English | [`dist/mdx/BanglaAcademy/BA Bangla-English Dictionary.mdx`](dist/mdx/BanglaAcademy/BA%20Bangla-English%20Dictionary.mdx) |
| English-Bangla | [`dist/mdx/BanglaAcademy/BA English-Bangla Dictionary.mdx`](dist/mdx/BanglaAcademy/BA%20English-Bangla%20Dictionary.mdx) |

These dictionaries share `academy.css` and `SolaimanLipi.ttf` in `dist/mdx/BanglaAcademy/`. Copy the selected `.mdx` beside those two files in your MDict reader. The PNG files in that folder are optional dictionary icons.

### Simple Bengali

[`data/BengaliDictionary.json`](data/BengaliDictionary.json) is based on the [BengaliDictionary project by Minhas Kamal](https://github.com/MinhasKamal/BengaliDictionary). Its MDX has a Bengali and an English lookup entry for each source object. Each entry shows its headword pronunciation and paired word, then Bengali and English meaning/synonym tabs. English examples appear only in the English tab.

| Lookup headwords | MDict file |
| --- | --- |
| Bengali and English | [`dist/mdx/SimpleBengali/Simple Bengali Dictionary.mdx`](dist/mdx/SimpleBengali/Simple%20Bengali%20Dictionary.mdx) |

The dictionary uses the shared `simple-bengali.css`, `simple-bengali.js`, and `TiroBangla-Regular.ttf` files in `dist/mdx/SimpleBengali/`.

### BD Lexicon

[`data/bdlexicon-entries.json`](data/bdlexicon-entries.json) contains Bengali headwords with frequency, year introduced, and senses grouped by part of speech. Each sense can include a Bengali meaning, examples, synonyms, and English translations. The source corpus is the [bdLexicon corpus](https://corpus.bangla.gov.bd/corpus/bd-lexicon).

| Dictionary | MDict file |
| --- | --- |
| Bengali | [`dist/mdx/BDLexicon/BD Lexicon Bangla Dictionary.mdx`](dist/mdx/BDLexicon/BD%20Lexicon%20Bangla%20Dictionary.mdx) |

The entry view uses its own `bd-lexicon.css` and `bd-lexicon.js`. A single-sense entry shows its meaning directly; multiple senses get underlined tabs labeled by sense number and part of speech. Each sense contains its meaning, Bangla and English synonym tabs, and briefly animated collapsible examples. Positive frequency has a badge, and the year introduced appears when present. Keep those two assets and `TiroBangla-Regular.ttf` beside the MDX.

## Building

### Requirements

- Node.js and `pnpm`
- Python with [`mdict-utils`](https://github.com/liuyug/mdict-utils), either at `~/.venvs/mdict-utils/bin/mdict` or available as `mdict` on `PATH`

Install dependencies:

```bash
pnpm install
```

Build the ProjectShobdo MDict:

```bash
pnpm run build:mdx
```

This creates `dist/mdx/Shobdo/shobdo.txt` and packs it as `dist/mdx/Shobdo/Shobdo Bangla Dictionary.mdx`.

Build the Bangla Academy MDicts from `data/scraped/*.json`:

```bash
pnpm run build:mdx:ba
```

Build the Simple Bengali dictionary from `data/BengaliDictionary.json`:

```bash
pnpm run build:mdx:sb
```

Build the BD Lexicon dictionary from `data/bdlexicon-entries.json`:

```bash
pnpm run build:mdx:bl
```

Build the ProjectShobdo JSON, CSV, SQL, and XML distributions:

```bash
pnpm run build:others
```

`packMdx()` in [`scripts/utils.mjs`](scripts/utils.mjs) accepts output, source, title, and description paths relative to `dist/mdx`. Each collection can keep its build files and assets in a separate subdirectory. This supports adding more Bengali dictionaries without combining their data or metadata.

## Quick start

### Node.js

```javascript
import dictionary from "./dist/json/dictionary.min.json" with { type: "json" };

const wordData = dictionary.find((entry) => entry.word === "অভিধান");
console.log(wordData);
```

### Python

```python
import pandas as pd

df = pd.read_csv("dist/csv/dictionary.csv")
print(df.head())
```

## Upstream ProjectShobdo

| Platform | Link |
| --- | --- |
| Web app | [inanxr.github.io/ProjectShobdo](https://inanxr.github.io/ProjectShobdo/) |
| Kaggle dataset | [kaggle.com/datasets/inanxr/project-shobdo](https://kaggle.com/datasets/inanxr/project-shobdo) |
| Kaggle notebook | [kaggle.com/code/inanxr/shobdo](https://kaggle.com/code/inanxr/shobdo) |
| Hugging Face | [huggingface.co/datasets/inanxr/ProjectShobdo](https://huggingface.co/datasets/inanxr/ProjectShobdo) |

### Credits

- Original ProjectShobdo author: **Inan** — [inan.iseer.co](https://inan.iseer.co) · [inan@iseer.co](mailto:inan@iseer.co)
- Repository maintainer: **Nazmul Hassan**
- Accessible Dictionary: YPSA ICT and Resource Center on Disability (IRCD), with support from a2i

## License

Copyright © 2025 Inan (Original ProjectShobdo).

The repository is licensed under [Apache License 2.0](LICENSE) and the package metadata lists [CC-BY-SA-4.0](package.json). Source dictionary collections may have their own terms; retain source attribution when using or redistributing them.
