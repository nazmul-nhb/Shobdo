// @ts-check
/// <reference path="./index.d.ts" />

import fsp from "node:fs/promises";
import path from "node:path";
import { setImmediate } from "node:timers/promises";
import { estimator } from "nhb-scripts";
import { Stylog } from "toolbox-x/stylog";
import { DIST_DIR, DIST_SUBDIRS, green, red } from "./constants.mjs";
import {
	ensureDir,
	escapeCsv,
	escapeXml,
	hasText,
	loadDictionary,
	toSqlValue,
} from "./utils.mjs";

/**
 * Writes the minified JSON distribution file.
 * @param {Array<Word>} dictionary
 */
async function buildMinJson(dictionary) {
	await setImmediate();
	await fsp.writeFile(
		path.join(DIST_DIR, "json", "dictionary.min.json"),
		JSON.stringify(dictionary),
		"utf8",
	);
}

/**
 * Writes the CSV distribution file.
 * @param {Array<Word>} dictionary
 */
async function buildCsv(dictionary) {
	await setImmediate();
	const csvHeader = [
		"word",
		"pronunciation",
		"part_of_speech",
		"meanings",
		"english_translation",
		"examples",
		"etymology_source",
		"etymology_derivation",
	];
	const csvRows = [csvHeader.join(",")];

	for (const entry of dictionary) {
		csvRows.push(
			[
				escapeCsv(entry.word),
				escapeCsv(entry.pronunciation),
				escapeCsv(entry.part_of_speech),
				escapeCsv((entry.meanings || []).join(" | ")),
				escapeCsv(entry.english_translation),
				escapeCsv((entry.examples || []).join(" | ")),
				escapeCsv(entry.etymology?.source_language),
				escapeCsv(entry.etymology?.derivation),
			].join(","),
		);
	}

	await fsp.writeFile(
		path.join(DIST_DIR, "csv", "dictionary.csv"),
		csvRows.join("\n"),
		"utf8",
	);
}

/**
 * Writes the TEI-XML distribution file.
 * @param {Array<Word>} dictionary
 */
async function buildXml(dictionary) {
	await setImmediate();
	const chunks = [
		`<?xml version="1.0" encoding="UTF-8"?>
<TEI xmlns="http://www.tei-c.org/ns/1.0">
  <teiHeader>
    <fileDesc>
      <titleStmt>
        <title>ProjectShobdo: Bengali Lexical Corpus</title>
      </titleStmt>
      <publicationStmt>
        <p>Openly released under CC-BY-SA 4.0</p>
      </publicationStmt>
      <sourceDesc>
        <p>Born from the Iseer Thesaurus project.</p>
      </sourceDesc>
    </fileDesc>
  </teiHeader>
  <text>
    <body>`,
	];

	dictionary.forEach((entry, index) => {
		const hasEtymSrc = hasText(entry.etymology?.source_language);
		const hasEtymDeriv = hasText(entry.etymology?.derivation);
		const hasEtym = hasEtymSrc || hasEtymDeriv;

		chunks.push(`
      <entry xml:id="entry_${index}">
        <form>
          <orth>${escapeXml(entry.word)}</orth>
          ${hasText(entry.pronunciation) ? `<pron>${escapeXml(entry.pronunciation)}</pron>` : ""}
        </form>
        ${
					hasText(entry.part_of_speech)
						? `<gramGrp>
          <pos>${escapeXml(entry.part_of_speech)}</pos>
        </gramGrp>`
						: ""
				}
        <sense>
          ${(entry.meanings || []).map((m) => `<def>${escapeXml(m)}</def>`).join("\n          ")}
          ${hasText(entry.english_translation) ? `<cit type="translation" xml:lang="en"><quote>${escapeXml(entry.english_translation)}</quote></cit>` : ""}
          ${(entry.examples || []).map((ex) => `<cit type="example"><quote>${escapeXml(ex)}</quote></cit>`).join("\n          ")}
        </sense>
        ${hasEtym ? `<etym>${hasEtymSrc ? `<lang>${escapeXml(entry.etymology?.source_language)}</lang>` : ""}${hasEtymDeriv ? escapeXml(entry.etymology?.derivation) : ""}</etym>` : ""}
      </entry>`);
	});

	chunks.push(`
    </body>
  </text>
</TEI>`);

	await fsp.writeFile(
		path.join(DIST_DIR, "xml", "dictionary.xml"),
		chunks.join(""),
		"utf8",
	);
}

/**
 * Writes the SQLite-compatible SQL dump file.
 * @param {Array<Word>} dictionary
 */
async function buildSql(dictionary) {
	await setImmediate();
	const chunks = [
		`CREATE TABLE entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word TEXT NOT NULL,
  pronunciation TEXT,
  part_of_speech TEXT,
  english_translation TEXT,
  etymology_source TEXT,
  etymology_derivation TEXT
);

CREATE TABLE meanings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id INTEGER,
  meaning TEXT NOT NULL,
  FOREIGN KEY(entry_id) REFERENCES entries(id)
);

CREATE TABLE examples (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id INTEGER,
  example TEXT NOT NULL,
  FOREIGN KEY(entry_id) REFERENCES entries(id)
);

BEGIN TRANSACTION;
`,
	];

	dictionary.forEach((entry, index) => {
		const entryId = index + 1;
		const word = toSqlValue(entry.word);
		const pron = toSqlValue(entry.pronunciation);
		const pos = toSqlValue(entry.part_of_speech);
		const eng = toSqlValue(entry.english_translation);
		const etymSrc = toSqlValue(entry.etymology?.source_language);
		const etymDer = toSqlValue(entry.etymology?.derivation);

		chunks.push(
			`INSERT INTO entries (id, word, pronunciation, part_of_speech, english_translation, etymology_source, etymology_derivation) VALUES (${entryId}, ${word}, ${pron}, ${pos}, ${eng}, ${etymSrc}, ${etymDer});\n`,
		);

		for (const m of entry.meanings || []) {
			chunks.push(
				`INSERT INTO meanings (entry_id, meaning) VALUES (${entryId}, ${toSqlValue(m)});\n`,
			);
		}

		for (const ex of entry.examples || []) {
			chunks.push(
				`INSERT INTO examples (entry_id, example) VALUES (${entryId}, ${toSqlValue(ex)});\n`,
			);
		}
	});

	chunks.push("COMMIT;\n");

	await fsp.writeFile(
		path.join(DIST_DIR, "sql", "dictionary.sql"),
		chunks.join(""),
		"utf8",
	);
}

async function main() {
	try {
		await Promise.all(
			DIST_SUBDIRS.map((dir) => ensureDir(path.join(DIST_DIR, dir))),
		);

		const dictionary = await estimator(
			loadDictionary(),
			green.toANSI("Loading dictionary"),
		);

		green.log(`✓ Loaded ${dictionary.length} entries.`);

		await estimator(
			Promise.all([
				buildMinJson(dictionary),
				buildCsv(dictionary),
				buildXml(dictionary),
				buildSql(dictionary),
			]),
			green.toANSI("Generating JSON, CSV, XML, and SQL exports"),
		);
		green.log(`✓ Build complete! Check ${Stylog.bold.toANSI("dist/")} folder.`);
	} catch (error) {
		red.log(error);
		throw error;
	}
}

main().catch(console.dir);
