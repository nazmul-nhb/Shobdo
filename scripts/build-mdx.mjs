// @ts-check
/// <reference path="./index.d.ts" />

import { execFile } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import { promisify } from "node:util";
import { estimator } from "nhb-scripts";
import {
	DESC_FILE,
	green,
	MDX_DIR,
	OUT_MDX,
	OUT_TXT,
	red,
	TITLE_FILE,
	VENV_MDICT,
} from "./constants.mjs";
import { ensureDir, escapeHtml, hasText, loadDictionary } from "./utils.mjs";

const execFileAsync = promisify(execFile);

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
					`<span class="shobdo-etym-src">${escapeHtml(entry.etymology.source_language?.trim() || "")}</span>`,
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

/**
 * Generates the MDict source text file from the dictionary JSON.
 * @returns {Promise<number>}
 */
async function buildMdxTxt() {
	try {
		await ensureDir(MDX_DIR);
		const dictionary = await loadDictionary();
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
		red.log(error);
		throw error;
	}
}

/**
 * Packs the generated MDict source text file into an `.mdx` archive.
 * @returns {Promise<void>}
 */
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
		red.log(error);
		throw error;
	}
}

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
