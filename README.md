# Shobdo — Bengali Dictionary & MDX Build (Fork of ProjectShobdo)

![Project Shobdo Banner](assets/banner.png)

> [!NOTE]
> **Active Development Fork:** This repository is forked from [ProjectShobdo](https://inanxr.github.io/ProjectShobdo/) and is currently under active development by **Nazmul Hassan**.
>
> **Primary goals of this fork:**
>
> 1. **MDict (`.mdx`) Distribution:** Generate a clean, styled, interactive `.mdx` dictionary (`dist/mdx/Shobdo Bangla Dictionary.mdx`) using `mdict-utils` with external CSS, JS, and the `TiroBangla` font (kept outside `.mdd`).
> 2. **Corpus Cleanup:** Audit and polish `data/dictionary.json` to fix structural, formatting, and data-quality issues in the original corpus.

---

## 📦 Dataset & Dictionary Formats

![Data Formats](assets/formats.png)

| Format          | File Path                                                                            | Ideal Use Case                                                   |
| :-------------- | :----------------------------------------------------------------------------------- | :--------------------------------------------------------------- |
| **MDX (MDict)** | [`dist/mdx/Shobdo Bangla Dictionary.mdx`](dist/mdx/Shobdo%20Bangla%20Dictionary.mdx) | Offline dictionary apps (GoldenDict, DictTango, BlueDict, MDict) |
| **JSON**        | [`dist/json/dictionary.min.json`](dist/json/dictionary.min.json)                     | Web Applications, REST APIs, NoSQL Databases                     |
| **CSV**         | [`dist/csv/dictionary.csv`](dist/csv/dictionary.csv)                                 | Data Science (Pandas/R), Spreadsheet Analysis                    |
| **SQL**         | [`dist/sql/dictionary.sql`](dist/sql/dictionary.sql)                                 | Mobile Apps (Android/iOS), Offline Storage                       |
| **XML**         | [`dist/xml/dictionary.xml`](dist/xml/dictionary.xml)                                 | Linguistic Research, TEI-Lite Compliance                         |

---

## 📖 Using the MDict (`.mdx`) Dictionary

CSS, JavaScript, and the `TiroBangla` font are intentionally kept **external** (not packed into a `.mdd` archive). Copy the following files from [`dist/mdx/`](dist/mdx/) into the same dictionary folder in your MDict reader:

- `Shobdo Bangla Dictionary.mdx`
- `shobdo.css`
- `shobdo.js`
- `TiroBangla-Regular.ttf`
- `Shobdo Bangla Dictionary.png` *(optional dictionary icon)*

---

## 🚀 Quick Start

### For Developers (Node.js/JavaScript)

```javascript
import dictionary from "./dist/json/dictionary.min.json" with { type: "json" };

const wordData = dictionary.find((entry) => entry.word === "অভিধান");
console.log(wordData);
```

### For Researchers (Python)

```python
import pandas as pd

df = pd.read_csv("dist/csv/dictionary.csv")
print(df.head())
```

---

## 🛠️ Build from Source

`data/dictionary.json` is the **Single Source of Truth**.

### Prerequisites

- **Node.js** (with `pnpm`)
- **Python + [`mdict-utils`](https://github.com/liuyug/mdict-utils)** (either installed in `~/.venvs/mdict-utils/bin/mdict` or available as `mdict` on `PATH`)

### Commands

1. **Install Dependencies**

   ```bash
   pnpm install
   ```

2. **Build MDict (`.txt` + `.mdx`)**

   ```bash
   pnpm run build:mdx
   ```

   Runs `scripts/build-mdx.mjs` to generate `dist/mdx/shobdo.txt` and pack `dist/mdx/Shobdo Bangla Dictionary.mdx`.

3. **Build Other Formats (JSON, CSV, XML, SQL)**

   ```bash
   pnpm run build:others
   ```

   Runs `scripts/build.mjs` to regenerate `dist/json/`, `dist/csv/`, `dist/xml/`, and `dist/sql/`.

---

## 🔗 Upstream ProjectShobdo Links

This fork builds upon the original **ProjectShobdo** corpus (~45,630 Bengali words):

| Platform                | Link                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------- |
| 🌐 **Web App**          | [inanxr.github.io/ProjectShobdo](https://inanxr.github.io/ProjectShobdo/)                            |
| 📊 **Kaggle Dataset**   | [kaggle.com/datasets/inanxr/project-shobdo](https://www.kaggle.com/datasets/inanxr/project-shobdo)   |
| 📓 **Kaggle Notebook**  | [kaggle.com/code/inanxr/shobdo](https://www.kaggle.com/code/inanxr/shobdo)                           |
| 🤗 **HuggingFace**      | [huggingface.co/datasets/inanxr/ProjectShobdo](https://huggingface.co/datasets/inanxr/ProjectShobdo) |

### Credits

- **Original Author (ProjectShobdo):** **Inan** — [inan.iseer.co](https://inan.iseer.co) • [inan@iseer.co](mailto:inan@iseer.co)
- **Fork Maintainer (MDX & Corpus Cleanup):** **Nazmul Hassan**

---

## 📄 License

Copyright © 2025 Inan (Original ProjectShobdo).

This project is licensed under the **Apache License, Version 2.0** (see [LICENSE](LICENSE)) / **CC-BY-SA-4.0** (see [package.json](package.json)).

**Summary of Permissions:**

- ✅ **Commercial Use**
- ✅ **Modification**
- ✅ **Distribution**
- ✅ **Private Use**

**Conditions:**

- You must preserve the copyright and license notices.
- State changes made to the code.
