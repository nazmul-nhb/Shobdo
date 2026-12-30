// @ts-check

import { once } from "node:events";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { estimator } from "nhb-scripts";
import { isNonEmptyString, isString, isValidArray } from "toolbox-x/guards";
import { green, MDX_DIR, ROOT_DIR } from "./constants.mjs";
import { ensureDir, escapeHtml, packMdx } from "./utils.mjs";

const OUTPUT_DIR = path.join(MDX_DIR, "SimpleBengali");
const SOURCE_FILE = path.join(ROOT_DIR, "data", "BengaliDictionary.json");
const SOURCE_URL = "https://github.com/MinhasKamal/BengaliDictionary";
const OUTPUT_NAME = "Simple Bengali Dictionary";
// const FONT_SOURCE = path.join(MDX_DIR, "Shobdo", "TiroBangla-Regular.ttf");
const STYLESHEET = "simple-bengali.css";
const SCRIPT = "simple-bengali.js";

/** @param {unknown} value */
function nonEmptyStrings(value) {
	return isValidArray(value) ? value.filter(isNonEmptyString) : [];
}

/** @param {unknown} value */
function pronunciation(value) {
	return isString(value) && value.trim().length > 0 ? `/${value.trim()}/` : "";
}

/**
 * Render a synonym list or a localized empty state.
 * @param {unknown} value
 * @param {string} emptyLabel
 */
function renderSynonyms(value, emptyLabel) {
	const synonyms = nonEmptyStrings(value);
	if (synonyms.length === 0) return `<p class="simple-empty">${emptyLabel}</p>`;
	return `<ul class="simple-synonyms">${synonyms
		.map((synonym) => `<li>${escapeHtml(synonym.trim())}</li>`)
		.join("")}</ul>`;
}

/**
 * Render the two language panels. Sentences retain their source emphasis HTML;
 * synonym text is escaped before insertion.
 * @param {Record<string, any>} entry
 */
function renderPanels(entry) {
	const sentences = nonEmptyStrings(entry.sents);
	const examples = sentences.length
		? `<section class="simple-examples"><h3>Examples</h3><ol>${sentences
				.map((sentence) => `<li>${sentence}</li>`)
				.join("")}</ol></section>`
		: "";
	return [
		'<div class="simple-tabs" role="tablist" aria-label="Meanings and synonyms">',
		'<button class="simple-tab is-active" type="button" role="tab" aria-selected="true" data-simple-tab="bn">বাংলা</button>',
		'<button class="simple-tab" type="button" role="tab" aria-selected="false" data-simple-tab="en">English</button>',
		"</div>",
		'<section class="simple-panel is-active" role="tabpanel" data-simple-panel="bn">',
		'<h3 class="simple-panel-title">বাংলা অর্থ ও সমার্থক</h3>',
		renderSynonyms(entry.bn_syns, "বাংলা অর্থ বা সমার্থক শব্দ পাওয়া যায় নি!"),
		"</section>",
		'<section class="simple-panel" role="tabpanel" data-simple-panel="en" hidden>',
		'<h3 class="simple-panel-title">English meanings &amp; synonyms</h3>',
		renderSynonyms(entry.en_syns, "No English meanings or synonyms not found!"),
		examples,
		"</section>",
	].join("");
}

/**
 * Render an entry for one lookup headword. The other language's form is shown
 * directly beneath the headword, followed by both synonym panels.
 * @param {Record<string, any>} entry
 * @param {string} lookupLanguage
 */
function renderEntry(entry, lookupLanguage) {
	const isBanglaLookup = lookupLanguage === "bn";
	const headword = isString(entry[lookupLanguage])
		? entry[lookupLanguage].trim()
		: "";
	const pron = isValidArray(entry.pron)
		? pronunciation(entry.pron[isBanglaLookup ? 1 : 0])
		: "";
	const counterPron = isValidArray(entry.pron)
		? pronunciation(entry.pron[isBanglaLookup ? 0 : 1])
		: "";
	const counterpartField = isBanglaLookup ? "en" : "bn";
	const counterpart = isString(entry[counterpartField])
		? entry[counterpartField].trim()
		: "";
	const counterpartLabel = isBanglaLookup ? "English" : "বাংলা";
	const counterpartLang = isBanglaLookup ? "en" : "bn";
	return [
		`<link rel="stylesheet" type="text/css" href="${STYLESHEET}" />`,
		`<script type="text/javascript" charset="utf-8" src="${SCRIPT}"></script>`,
		'<article class="simple-entry" style="--simple-scale: 1">',
		'<header class="simple-header"><div class="simple-heading">',
		`<h1 class="simple-word" lang="${lookupLanguage}">${escapeHtml(headword)}</h1>`,
		pron
			? `<span class="simple-pron">${isBanglaLookup ? escapeHtml(pron).toLowerCase() : escapeHtml(pron)}</span>`
			: "",
		"</div>",
		'<div class="simple-actions" aria-label="Font size">',
		'<button class="simple-btn" type="button" data-simple-font="down" title="Smaller text">A−</button>',
		'<button class="simple-btn" type="button" data-simple-font="up" title="Larger text">A+</button>',
		"</div></header>",
		counterpart
			? `<p class="simple-counterpart"><span>${counterpartLabel}</span><b lang="${counterpartLang}">${escapeHtml(counterpart)}</b> ${counterPron ? `<span class="simple-pron">${isBanglaLookup ? escapeHtml(counterPron) : escapeHtml(counterPron).toLowerCase()}</span>` : ""}</p>`
			: "",
		renderPanels(entry),
		"</article>",
	].join("");
}

/**
 * Write both lookup entries for each source object into one MDict source file.
 * @param {Array<Record<string, any>>} dictionary
 */
async function writeSource(dictionary) {
	const txtPath = path.join(OUTPUT_DIR, `${OUTPUT_NAME}.txt`);
	const stream = fs.createWriteStream(txtPath, { encoding: "utf8" });
	let count = 0;
	for (const entry of dictionary) {
		for (const lookupLanguage of ["bn", "en"]) {
			const headword = isString(entry[lookupLanguage])
				? entry[lookupLanguage].trim().replace(/[\r\n]+/g, " ")
				: "";
			if (!headword) continue;
			const html = renderEntry(entry, lookupLanguage);
			if (!stream.write(`${headword}\n${html}\n</>\n`))
				await once(stream, "drain");
			count += 1;
		}
	}
	await new Promise((resolve, reject) => {
		stream.once("error", reject);
		stream.end(resolve);
	});
	return { txtPath, count };
}

await ensureDir(OUTPUT_DIR);
const source = (await fsp.readFile(SOURCE_FILE, "utf8")).replace(/^\uFEFF/, "");
const dictionary = JSON.parse(source);
// await fsp.copyFile(
// 	FONT_SOURCE,
// 	path.join(OUTPUT_DIR, "TiroBangla-Regular.ttf"),
// );
await fsp.writeFile(
	path.join(OUTPUT_DIR, `${OUTPUT_NAME} title.html`),
	`${OUTPUT_NAME}\n`,
	"utf8",
);
await fsp.writeFile(
	path.join(OUTPUT_DIR, `${OUTPUT_NAME} description.html`),
	`<p>This Bengali-English dictionary is based on the <a href="${SOURCE_URL}">BengaliDictionary project by Minhas Kamal</a>.</p><p>Each Bengali and English headword has its matching pronunciation, the paired word, both language synonym panels, and English examples where available.</p>\n<p>Converted into MDX by <a href="http://nazmul-nhb.vercel.app/">Nazmul Hassan</a></p>`,
	"utf8",
);

const { txtPath, count } = await estimator(
	writeSource(dictionary),
	green.toANSI("Generating Simple Bengali dictionary source"),
);

green.log(`✓ Generated ${txtPath} with ${count} lookup entries.`);

await estimator(
	packMdx(
		`SimpleBengali/${OUTPUT_NAME}.mdx`,
		`SimpleBengali/${OUTPUT_NAME}.txt`,
		`SimpleBengali/${OUTPUT_NAME} title.html`,
		`SimpleBengali/${OUTPUT_NAME} description.html`,
	),
	green.toANSI("Packing Simple Bengali dictionary"),
);
