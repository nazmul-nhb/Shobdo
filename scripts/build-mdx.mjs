// @ts-check
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const SOURCE_FILE = path.join(ROOT_DIR, "data", "dictionary.json");
const OUT_DIR = path.join(ROOT_DIR, "dist", "mdx");
const OUT_TXT = path.join(OUT_DIR, "shobdo.txt");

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
 * @param {string | null | undefined} value
 * @returns {value is string}
 */
function hasText(value) {
	return typeof value === "string" && value.trim().length > 0;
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

function buildMdxTxt() {
	fs.mkdirSync(OUT_DIR, { recursive: true });
	/** @type {Array<Word>} */
	const dictionary = JSON.parse(fs.readFileSync(SOURCE_FILE, "utf8"));
	const stream = fs.createWriteStream(OUT_TXT, { encoding: "utf8" });

	let count = 0;
	for (const entry of dictionary) {
		if (!hasText(entry.word)) continue;
		const headword = entry.word.trim().replace(/\r?\n+/g, " ");
		const html = renderEntryHtml(entry);
		stream.write(`${headword}\n${html}\n</>\n`);
		count++;
	}

	stream.end(() => {
		console.log(`Generated ${OUT_TXT} with ${count} entries.`);
	});
}

buildMdxTxt();
