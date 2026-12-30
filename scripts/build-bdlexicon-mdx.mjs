// @ts-check

import { once } from "node:events";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { estimator } from "nhb-scripts";
import { normalizeNumber } from "toolbox-x";
import { isPositiveInteger, isString, isValidObject } from "toolbox-x/guards";
import { green, MDX_DIR, ROOT_DIR } from "./constants.mjs";
import { ensureDir, escapeHtml, packMdx } from "./utils.mjs";

const OUTPUT_DIR = path.join(MDX_DIR, "BDLexicon");
const SOURCE_FILE = path.join(ROOT_DIR, "data", "bdlexicon-entries.json");
const OUTPUT_NAME = "BD Lexicon Bangla Dictionary";
const SOURCE_URL = "https://corpus.bangla.gov.bd/corpus/bd-lexicon";
const SITE_URL = "http://nazmul-nhb.vercel.app/";

/** @param {unknown} value */
function strings(value) {
	return Array.isArray(value)
		? value
				.filter((item) => isString(item) && item.trim())
				.map((item) => item.trim())
		: [];
}

/**
 * Flatten the part-of-speech and numbered-sense structure without changing its
 * source order.
 * @param {Record<string, any>} entry
 */
function getSenses(entry) {
	const definition = entry.definition;

	if (!isValidObject(definition)) {
		return [];
	}

	const senses = [];
	for (const [partOfSpeech, groupedSenses] of Object.entries(definition)) {
		if (!isValidObject(groupedSenses)) continue;

		for (const [senseKey, sense] of Object.entries(groupedSenses)) {
			if (!isValidObject(sense)) continue;

			senses.push({ partOfSpeech, senseKey, sense });
		}
	}
	return senses;
}

/**
 * @param {unknown} value
 * @param {string} emptyLabel
 */
function renderChips(value, emptyLabel) {
	const items = strings(value);

	if (!items.length) return `<p class="bd-empty">${emptyLabel}</p>`;

	return `<ul class="bd-chips">${items
		.map((item) => `<li>${escapeHtml(item)}</li>`)
		.join("")}</ul>`;
}

/** @param {Record<string, any>} sense */
function renderSynonymTabs(sense) {
	return [
		'<section class="bd-synonyms">',
		'<div class="bd-synonym-tabs" role="tablist" aria-label="Synonyms and translations">',
		'<button class="bd-synonym-tab is-active" type="button" role="tab" aria-selected="true" data-bd-syn-tab="bn">বাংলা</button>',
		'<button class="bd-synonym-tab" type="button" role="tab" aria-selected="false" data-bd-syn-tab="en">English</button>',
		"</div>",
		'<section class="bd-synonym-panel is-active" role="tabpanel" data-bd-syn-panel="bn">',
		`<h3 class="bd-panel-title">সমার্থক শব্দ</h3>${renderChips(sense.synonyms, "সমার্থক শব্দ পাওয়া যায় নি!")}`,
		"</section>",
		'<section class="bd-synonym-panel" role="tabpanel" data-bd-syn-panel="en" hidden>',
		`<h3 class="bd-panel-title">English Synonyms</h3>${renderChips(sense.translations, "No English translations found.")}`,
		"</section>",
		"</section>",
	].join("");
}

/** @param {Record<string, any>} sense */
function renderExamples(sense) {
	const examples = strings(sense.examples);
	if (!examples.length) return "";
	return [
		'<section class="bd-section bd-examples">',
		'<div class="bd-section-header"><h3>Examples</h3><button class="bd-toggle" type="button" data-bd-toggle aria-expanded="true">লুকান</button></div>',
		`<div class="bd-section-body"><ol>${examples.map((example) => `<li lang="bn">${escapeHtml(example)}</li>`).join("")}</ol></div>`,
		"</section>",
	].join("");
}

/** @param {{partOfSpeech: string, senseKey: string, sense: Record<string, any>}} item */
function renderSenseContent(item) {
	const meaning = isString(item.sense.meaning) ? item.sense.meaning.trim() : "";
	return [
		'<div class="bd-sense-content">',
		meaning
			? `<p class="bd-meaning" lang="bn">${escapeHtml(meaning)}</p>`
			: '<p class="bd-meaning bd-empty">অর্থ পাওয়া যায় নি!</p>',
		renderSynonymTabs(item.sense),
		renderExamples(item.sense),
		"</div>",
	].join("");
}

/** @param {Array<{partOfSpeech: string, senseKey: string, sense: Record<string, any>}>} senses */
function renderSenseContentGroup(senses) {
	if (!senses.length) return '<p class="bd-empty">কোনো অর্থ পাওয়া যায় নি!</p>';
	if (senses.length === 1) return renderSenseContent(senses[0]);
	return [
		'<section class="bd-sense-switcher">',
		'<div class="bd-sense-tabs" role="tablist" aria-label="Parts of speech and senses">',
		...senses.map(({ partOfSpeech, senseKey }, index) => {
			const number = senseKey.match(/\d+/u)?.[0] ?? String(index + 1);
			return `<button class="bd-sense-tab${index === 0 ? " is-active" : ""}" type="button" role="tab" aria-selected="${index === 0}" data-bd-sense-tab="${index}">${escapeHtml(`${number} ${partOfSpeech}`)}</button>`;
		}),
		"</div>",
		...senses.map(
			(item, index) =>
				`<section class="bd-sense-panel${index === 0 ? " is-active" : ""}" role="tabpanel" data-bd-sense-panel="${index}"${index === 0 ? "" : " hidden"}>${renderSenseContent(item)}</section>`,
		),
		"</section>",
	].join("");
}

/** @param {Record<string, any>} entry */
function renderEntry(entry) {
	const word = isString(entry.word) ? entry.word.trim() : "";
	const frequency = normalizeNumber(entry.frequency);
	const year = normalizeNumber(entry.year_introduced);
	const metadata = [];

	if (isPositiveInteger(frequency)) {
		metadata.push(
			`<span class="bd-frequency" title="Word frequency"><span class="bd-frequency-icon" aria-hidden="true">▂▄▆</span><span>Frequency:</span><b>${frequency.toLocaleString("en-US")}</b></span>`,
		);
	}

	if (isPositiveInteger(year)) {
		metadata.push(
			`<span class="bd-year"><span class="bd-year-icon" aria-hidden="true"></span><span>Year introduced:</span><b>${year}</b></span>`,
		);
	}

	return [
		'<link rel="stylesheet" type="text/css" href="bd-lexicon.css" />',
		'<script type="text/javascript" charset="utf-8" src="bd-lexicon.js"></script>',
		'<article class="bd-entry" style="--bd-scale: 1">',
		'<header class="bd-header"><div class="bd-heading">',
		`<h1 class="bd-word" lang="bn">${escapeHtml(word)}</h1>`,
		"</div>",
		'<div class="bd-actions" aria-label="Font size">',
		'<button class="bd-button" type="button" data-bd-font="down" title="Smaller text">A−</button>',
		'<button class="bd-button" type="button" data-bd-font="up" title="Larger text">A+</button>',
		"</div></header>",
		metadata.length
			? `<div class="bd-metadata">${metadata.join("")}</div>`
			: "",
		renderSenseContentGroup(getSenses(entry)),
		"</article>",
	].join("");
}

/** @param {Array<Record<string, any>>} dictionary */
async function writeSource(dictionary) {
	const txtPath = path.join(OUTPUT_DIR, `${OUTPUT_NAME}.txt`);
	const stream = fs.createWriteStream(txtPath, { encoding: "utf8" });
	let count = 0;
	for (const entry of dictionary) {
		if (!isString(entry?.word) || !entry.word.trim()) continue;
		const headword = entry.word.trim().replace(/[\r\n]+/gu, " ");
		if (!stream.write(`${headword}\n${renderEntry(entry)}\n</>\n`)) {
			await once(stream, "drain");
		}
		count++;
	}
	await new Promise((resolve, reject) => {
		stream.once("error", reject);
		stream.end(resolve);
	});
	return { txtPath, count };
}

await ensureDir(OUTPUT_DIR);
const dictionary = JSON.parse(await fsp.readFile(SOURCE_FILE, "utf8"));

await fsp.writeFile(
	path.join(OUTPUT_DIR, `${OUTPUT_NAME} title.html`),
	`${OUTPUT_NAME}\n`,
	"utf8",
);
await fsp.writeFile(
	path.join(OUTPUT_DIR, `${OUTPUT_NAME} description.html`),
	`<p>The bdLexicon corpus is a structured dataset consisting of Bengali words along with their corresponding lexical information. Each entry includes a word and its associated bdLexicon entry, with senses, parts of speech, lemma forms, examples, synonyms, and translations. The corpus advances Bengali language processing by supporting word sense disambiguation, semantic analysis, and machine translation, and by aiding the development of tailored language models.</p><p>Source: <a href="${SOURCE_URL}">bdLexicon corpus</a>.</p>\n<p>Converted into MDX by <a href="${SITE_URL}">Nazmul Hassan</a></p>`,
	"utf8",
);

const { txtPath, count } = await estimator(
	writeSource(dictionary),
	green.toANSI("Generating BD Lexicon dictionary source"),
);
green.log(`✓ Generated ${txtPath} with ${count} entries.`);

await estimator(
	packMdx(
		`BDLexicon/${OUTPUT_NAME}.mdx`,
		`BDLexicon/${OUTPUT_NAME}.txt`,
		`BDLexicon/${OUTPUT_NAME} title.html`,
		`BDLexicon/${OUTPUT_NAME} description.html`,
	),
	green.toANSI("Packing BD Lexicon dictionary"),
);
