// @ts-check
import "./index.d.ts";

import { execFile } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { estimator } from "nhb-scripts";
import { isString } from "toolbox-x/guards";
import { Stylog } from "toolbox-x/stylog";

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const SOURCE_FILE = path.join(ROOT_DIR, "data", "dictionary.json");
const OUT_DIR = path.join(ROOT_DIR, "dist", "mdx");
const OUT_TXT = path.join(OUT_DIR, "shobdo.txt");
const OUT_MDX = path.join(OUT_DIR, "Shobdo Bangla Dictionary.mdx");
const TITLE_FILE = path.join(OUT_DIR, "title.html");
const DESC_FILE = path.join(OUT_DIR, "description.html");
const VENV_MDICT = path.join(
	os.homedir(),
	".venvs",
	"mdict-utils",
	"bin",
	"mdict",
);

/**
 * @import { Uncertain } from 'toolbox-x/types'
 */

/**
 * Escapes HTML special characters and collapses internal newlines.
 * @param {string} value
 * @returns {string}
 */
function escapeHtml(value) {
	return String(value)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;")
		.replace(/\r?\n+/g, " ");
}

/**
 * Checks whether a nullable string has non-whitespace content.
 * @param {Uncertain<string>} value
 * @returns {value is string}
 */
function hasText(value) {
	return isString(value) && value.trim().length > 0;
}

/**
 * Renders a single dictionary entry into MDict-compatible HTML.
 * Omits any field that is null or empty.
 * @param {Word} entry
 * @returns {string}
 */
function renderEntryHtml(entry) {
	const parts = [
		'<link rel="stylesheet" type="text/css" href="shobdo.css" />',
		'<div class="shobdo-entry">',
	];

	// Header: word, pronunciation, part of speech, and interactive controls
	parts.push('<div class="shobdo-header"><div class="shobdo-title-group">');
	parts.push(`<h1 class="shobdo-word">${escapeHtml(entry.word)}</h1>`);
	if (hasText(entry.pronunciation)) {
		parts.push(
			`<span class="shobdo-pron">/${escapeHtml(entry.pronunciation.trim())}/</span>`,
		);
	}
	if (hasText(entry.part_of_speech)) {
		parts.push(
			`<span class="shobdo-pos">${escapeHtml(entry.part_of_speech.trim())}</span>`,
		);
	}
	parts.push("</div>");
	parts.push(
		'<div class="shobdo-actions">' +
			'<button type="button" class="shobdo-btn" data-shobdo-font="down" title="ফন্ট ছোট করুন">A-</button>' +
			'<button type="button" class="shobdo-btn" data-shobdo-font="up" title="ফন্ট বড় করুন">A+</button>' +
			"</div></div>",
	);

	// English translation
	if (hasText(entry.english_translation)) {
		parts.push(
			`<div class="shobdo-en"><span class="shobdo-en-label">English</span><span class="shobdo-en-text">${escapeHtml(entry.english_translation.trim())}</span></div>`,
		);
	}

	// Meanings
	const meanings = Array.isArray(entry.meanings)
		? entry.meanings.filter(hasText)
		: [];
	if (meanings.length > 0) {
		parts.push(
			'<div class="shobdo-section"><div class="shobdo-section-header"><span class="shobdo-section-title">অর্থ</span></div><div class="shobdo-section-body"><ol class="shobdo-meanings">',
		);
		for (const meaning of meanings) {
			parts.push(`<li>${escapeHtml(meaning.trim())}</li>`);
		}
		parts.push("</ol></div></div>");
	}

	// Examples (collapsible)
	const examples = Array.isArray(entry.examples)
		? entry.examples.filter(hasText)
		: [];
	if (examples.length > 0) {
		parts.push(
			'<div class="shobdo-section">' +
				'<div class="shobdo-section-header">' +
				'<span class="shobdo-section-title">উদাহরণ</span>' +
				'<button type="button" class="shobdo-toggle-btn" data-shobdo-toggle aria-expanded="true">লুকান</button>' +
				"</div>" +
				'<div class="shobdo-section-body"><ul class="shobdo-examples">',
		);
		for (const example of examples) {
			parts.push(`<li>${escapeHtml(example.trim())}</li>`);
		}
		parts.push("</ul></div></div>");
	}

	// Etymology (collapsible)
	if (entry.etymology) {
		const hasSrc = hasText(entry.etymology.source_language);
		const hasDeriv = hasText(entry.etymology.derivation);
		if (hasSrc || hasDeriv) {
			parts.push(
				'<div class="shobdo-section">' +
					'<div class="shobdo-section-header">' +
					'<span class="shobdo-section-title">ব্যুৎপত্তি</span>' +
					'<button type="button" class="shobdo-toggle-btn" data-shobdo-toggle aria-expanded="true">লুকান</button>' +
					"</div>" +
					'<div class="shobdo-section-body"><div class="shobdo-etym">',
			);
			if (hasSrc) {
				parts.push(
					`<span class="shobdo-etym-src">${escapeHtml(entry?.etymology?.source_language?.trim() || "")}</span>`,
				);
			}
			if (hasDeriv) {
				parts.push(
					`<span class="shobdo-etym-deriv">${escapeHtml(entry.etymology.derivation.trim())}</span>`,
				);
			}
			parts.push("</div></div></div>");
		}
	}

	parts.push("</div>");
	parts.push(
		'<script type="text/javascript" charset="utf-8" src="shobdo.js"></script>',
	);
	return parts.join("");
}

async function buildMdxTxt() {
	try {
		await fsp.mkdir(OUT_DIR, { recursive: true });
		const raw = await fsp.readFile(SOURCE_FILE, "utf8");
		/** @type {Array<Word>} */
		const dictionary = JSON.parse(raw);
		const stream = fs.createWriteStream(OUT_TXT, { encoding: "utf8" });

		let count = 0;
		for (const entry of dictionary) {
			if (!hasText(entry.word)) continue;
			const headword = entry.word.trim().replace(/\r?\n+/g, " ");
			const html = renderEntryHtml(entry);
			if (!stream.write(`${headword}\n${html}\n</>\n`)) {
				await once(stream, "drain");
			}
			count++;
		}

		await new Promise((resolve, reject) => {
			stream.once("error", reject);
			stream.end(resolve);
		});

		return count;
	} catch (error) {
		Stylog.ansi16("redBright").log(error);
		throw error;
	}
}

async function packMdx() {
	const mdictBin = fs.existsSync(VENV_MDICT) ? VENV_MDICT : "mdict";

	try {
		await execFileAsync(
			mdictBin,
			[
				"--title",
				TITLE_FILE,
				"--description",
				DESC_FILE,
				"-a",
				OUT_TXT,
				OUT_MDX,
			],
			{ maxBuffer: 10 * 1024 * 1024 },
		);
	} catch (error) {
		Stylog.ansi16("redBright").log(error);
		throw error;
	}
}

const green = Stylog.ansi16("greenBright");

async function main() {
	const count = await estimator(
		buildMdxTxt(),
		green.toANSI("Generating MDX Text File"),
	);

	green.log(`✓ Generated ${OUT_TXT} with ${count} entries.`);

	await estimator(packMdx(), green.toANSI("Packing MDX Dictionary"));
	green.log(`✓ Packed ${OUT_MDX}`);
}

main().catch(console.dir);
