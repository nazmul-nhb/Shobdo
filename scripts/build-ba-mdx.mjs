// @ts-check

import { once } from "node:events";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { estimator } from "nhb-scripts";
import { banglaToDigit } from "toolbox-x";
import { isString } from "toolbox-x/guards";
import { green, MDX_DIR, ROOT_DIR } from "./constants.mjs";
import { ensureDir, escapeHtml, packMdx } from "./utils.mjs";

const DICT_DIR = path.join(MDX_DIR, "BanglaAcademy");

/**
 * @import { Nullable } from "toolbox-x/types";
 * @typedef {{word: string, definition: string, html: string}} BADictionaryEntry
 * @typedef {{source: string, base: string, title: string, description: string}} BADictionaryConfig
 * @typedef {{base: string, number: string}} NumberedHeadword
 * @typedef {{number: string, entries: BADictionaryEntry[]}} NumberedSense
 * @typedef {{base: string, entries: BADictionaryEntry[], senses: NumberedSense[], written?: boolean}} SenseGroup
 */

/** @type {BADictionaryConfig[]} */
const dictionaries = [
	{
		source: path.join(ROOT_DIR, "data", "scraped", "bn-bn.json"),
		base: "BA Bangla-Bangla Dictionary",
		title: "BA Bangla-Bangla Dictionary",
		description:
			"A Bangla-Bangla dictionary based on Bangla Academy reference material, made available through Accessible Dictionary for clear and convenient Bengali word lookup.",
	},
	{
		source: path.join(ROOT_DIR, "data", "scraped", "bn-en.json"),
		base: "BA Bangla-English Dictionary",
		title: "BA Bangla-English Dictionary",
		description:
			"A Bangla-English dictionary based on Bangla Academy reference material, made available through Accessible Dictionary for clear and convenient English translations of Bengali words.",
	},
	{
		source: path.join(ROOT_DIR, "data", "scraped", "en-bn.json"),
		base: "BA English-Bangla Dictionary",
		title: "BA English-Bangla Dictionary",
		description:
			"An English-Bangla dictionary based on Bangla Academy reference material, made available through Accessible Dictionary for clear and convenient Bengali translations of English words.",
	},
];

/** @type {RegExp} */
const NUMBER_SUFFIX = /^(.*?)[\s\u00a0]*([০-৯0-9]+)$/u;

/**
 * @param {string} word
 * @returns {string[]}
 */
function splitHeadwords(word) {
	return word
		.split(",")
		.map((headword) => headword.trim())
		.filter(Boolean);
}

/**
 * @param {string} word
 * @returns {Nullable<NumberedHeadword>}
 */
function numberedHeadword(word) {
	const match = word.trim().match(NUMBER_SUFFIX);

	if (!match?.[1].trim()) return null;

	return { base: match[1].trim(), number: match[2] };
}

/**
 * @param {string} word
 * @returns {string}
 */
function stripNumber(word) {
	const match = word.trim().match(NUMBER_SUFFIX);
	return match?.[1].trim() || word.trim();
}

/**
 * @param {string} html
 * @param {string} headword
 * @returns {string}
 */
function replaceHeadword(html, headword) {
	return html.replace(
		/<span class="headword">[\s\S]*?<\/span>/u,
		`<span class="headword">${escapeHtml(headword)}</span>`,
	);
}

/**
 * @param {string} html
 * @returns {string}
 */
function withoutHeadword(html) {
	return html.replace(/<span class="headword">[\s\S]*?<\/span>/u, "");
}

/**
 * @param {fs.WriteStream} stream
 * @param {string} headword
 * @param {string} html
 * @returns {Promise<void>}
 */
function writeRecord(stream, headword, html) {
	return writeChunk(
		stream,
		`${headword.replace(/[\r\n]+/gu, " ")}\n${html}\n</>\n`,
	);
}

/**
 * @param {fs.WriteStream} stream
 * @param {string} content
 * @returns {Promise<void>}
 */
async function writeChunk(stream, content) {
	if (!stream.write(content)) await once(stream, "drain");
}

/**
 * @param {SenseGroup} group
 * @returns {string}
 */
function renderGroupedHtml(group) {
	const senses = group.senses;

	if (senses.length === 1) {
		return `<link rel="stylesheet" type="text/css" href="academy.css" /><div class="ba-entry ba-group"><h1 class="ba-group-title">${escapeHtml(group.base)}</h1>${senses[0].entries.map((entry) => `<section>${withoutHeadword(entry.html)}</section>`).join("")}</div>`;
	}

	const tabs = senses
		.map(
			(sense, idx) =>
				`<button class="ba-sense-tab${idx === 0 ? " is-active" : ""}" type="button" role="tab" aria-selected="${idx === 0}" data-ba-sense-tab="${idx}">${escapeHtml(sense.number)}</button>`,
		)
		.join("");

	const panels = senses
		.map(
			(sense, idx) =>
				`<section class="ba-sense-panel${idx === 0 ? " is-active" : ""}" role="tabpanel" data-ba-sense-panel="${idx}"${idx === 0 ? "" : " hidden"}>${sense.entries.map((entry) => `<div>${withoutHeadword(entry.html)}</div>`).join("")}</section>`,
		)
		.join("");

	return `<link rel="stylesheet" type="text/css" href="academy.css" /><script type="text/javascript" charset="utf-8" src="academy.js"></script><div class="ba-entry ba-group"><h1 class="ba-group-title">${escapeHtml(group.base)}</h1><div class="ba-sense-tabs" role="tablist" aria-label="Dictionary senses">${tabs}</div>${panels}</div>`;
}

/**
 * @param {BADictionaryEntry[]} entries
 * @returns {Map<string, SenseGroup>}
 */
function createGroups(entries) {
	/** @type {Map<string, SenseGroup>} */
	const groups = new Map();

	for (const entry of entries) {
		for (const variant of splitHeadwords(entry.word)) {
			const parsed = numberedHeadword(variant);

			if (!parsed) continue;

			let group = groups.get(parsed.base);

			if (!group) {
				group = { base: parsed.base, entries: [], senses: [] };
				groups.set(parsed.base, group);
			}

			if (!group.entries.includes(entry)) group.entries.push(entry);

			const numberValue = banglaToDigit(parsed.number);

			let sense = group.senses.find(
				(candidate) => banglaToDigit(candidate.number) === numberValue,
			);

			if (!sense) {
				sense = { number: parsed.number, entries: [] };
				group.senses.push(sense);
			}

			if (!sense.entries.includes(entry)) sense.entries.push(entry);
		}
	}

	for (const group of groups.values()) {
		group.senses.sort(
			(a, b) => banglaToDigit(a.number) - banglaToDigit(b.number),
		);
	}

	return groups;
}

/**
 * Get variants that belong to a numbered spelling family.
 * @param {BADictionaryEntry} entry
 * @param {string} base
 * @returns {string[]}
 */
function groupVariants(entry, base) {
	const variants = splitHeadwords(entry.word);

	if (!variants.some((variant) => numberedHeadword(variant)?.base === base)) {
		return [];
	}

	return variants.filter((variant) => {
		const parsed = numberedHeadword(variant);
		return parsed ? parsed.base === base : true;
	});
}

/**
 * @param {Map<string, string>} map
 * @param {BADictionaryEntry} entry
 * @param {string} mainHeadword
 * @param {?string} [base]
 * @returns {void}
 */
function addAliases(map, entry, mainHeadword, base = null) {
	const aliases = new Set();

	for (const variant of base
		? groupVariants(entry, base)
		: splitHeadwords(entry.word)) {
		const alias = stripNumber(variant);

		if (alias) aliases.add(alias);
	}

	for (const alias of aliases) {
		if (alias && alias !== mainHeadword && !map.has(alias)) {
			map.set(alias, mainHeadword);
		}
	}
}

/**
 * Write one dictionary source file in MDict's headword/HTML format.
 * @param {BADictionaryConfig} dictionary
 * @returns {Promise<{outputPath: string, count: number, aliasCount: number}>}
 */
async function writeDictionaryTxt(dictionary) {
	const outputPath = path.join(DICT_DIR, `${dictionary.base}.txt`);

	/** @type {BADictionaryEntry[]} */
	const entries = JSON.parse(await fsp.readFile(dictionary.source, "utf8"));

	/** @type {fs.WriteStream} */
	const stream = fs.createWriteStream(outputPath, { encoding: "utf8" });

	const groups = createGroups(entries);

	/** @type {Map<BADictionaryEntry, SenseGroup[]>} */
	const groupForEntry = new Map();

	for (const group of groups.values()) {
		for (const entry of group.entries) {
			const entryGroups = groupForEntry.get(entry) ?? [];
			entryGroups.push(group);
			groupForEntry.set(entry, entryGroups);
		}
	}

	/** @type {Map<string, string>} */
	const aliasTargetBySpelling = new Map();

	for (const group of groups.values()) {
		for (const entry of group.entries) {
			for (const variant of groupVariants(entry, group.base)) {
				const alias = stripNumber(variant);
				if (
					alias &&
					alias !== group.base &&
					!aliasTargetBySpelling.has(alias)
				) {
					aliasTargetBySpelling.set(alias, group.base);
				}
			}
		}
	}

	for (const entry of entries) {
		if (groupForEntry.has(entry) || numberedHeadword(entry.word)) continue;

		const variants = splitHeadwords(entry.word);

		if (variants.length < 2) continue;

		for (const alias of variants.slice(1)) {
			if (alias !== variants[0] && !aliasTargetBySpelling.has(alias)) {
				aliasTargetBySpelling.set(alias, variants[0]);
			}
		}
	}

	/** @type {Set<BADictionaryEntry>} */
	const redirectedAliasEntries = new Set(
		entries.filter(
			(entry) =>
				!groupForEntry.has(entry) &&
				/^\s*⇒/u.test(entry.definition) &&
				((splitHeadwords(entry.word).length === 1 &&
					aliasTargetBySpelling.has(entry.word.trim())) ||
					groups.has(entry.word.trim())),
		),
	);

	/** @type {Set<string>} */
	const mainHeadwords = new Set();
	for (const entry of entries) {
		if (redirectedAliasEntries.has(entry)) continue;

		const entryGroups = groupForEntry.get(entry);

		if (entryGroups) {
			for (const group of entryGroups) mainHeadwords.add(group.base);
		} else if (splitHeadwords(entry.word).length > 1) {
			mainHeadwords.add(splitHeadwords(entry.word)[0]);
		} else {
			mainHeadwords.add(entry.word.trim());
		}
	}

	/** @type {Map<string, string>} */
	const aliases = new Map();

	let count = 0,
		aliasCount = 0;

	for (const entry of entries) {
		if (!isString(entry?.word) || !entry.word.trim()) continue;
		if (!isString(entry?.html) || !entry.html.trim()) continue;
		if (redirectedAliasEntries.has(entry)) continue;

		const entryGroups = groupForEntry.get(entry);

		if (entryGroups) {
			for (const group of entryGroups) {
				if (group.written) continue;

				await writeRecord(stream, group.base, renderGroupedHtml(group));

				group.written = true;
				count++;

				for (const groupedEntry of group.entries) {
					addAliases(aliases, groupedEntry, group.base, group.base);
				}
			}
			continue;
		}

		const variants = splitHeadwords(entry.word);
		const headword = variants[0] ?? entry.word.trim();
		const needsHeadwordNormalization = entry.word.trim() !== headword;

		const sourceHtml = needsHeadwordNormalization
			? replaceHeadword(entry.html, headword)
			: entry.html;

		const html = `<link rel="stylesheet" type="text/css" href="academy.css" /><div class="ba-entry">${sourceHtml}</div>`;

		await writeRecord(stream, headword, html);

		count++;
		if (variants.length > 1 || needsHeadwordNormalization) {
			addAliases(aliases, entry, headword);
		}
	}

	for (const [alias, target] of aliases) {
		if (mainHeadwords.has(alias)) continue;

		await writeChunk(
			stream,
			`${alias.replace(/[\r\n]+/gu, " ")}\n@@@LINK=${target}\n</>\n`,
		);

		count++;
		aliasCount++;
	}

	await new Promise((resolve, reject) => {
		stream.once("error", reject);
		stream.end(resolve);
	});

	return { outputPath, count, aliasCount };
}

await ensureDir(DICT_DIR);

for (const dictionary of dictionaries) {
	const titlePath = path.join(DICT_DIR, `${dictionary.base} title.html`);
	const descriptionPath = path.join(
		DICT_DIR,
		`${dictionary.base} description.html`,
	);

	await fsp.writeFile(titlePath, `${dictionary.title}\n`, "utf8");
	await fsp.writeFile(
		descriptionPath,
		`<p>${dictionary.description}</p><p>Accessible Dictionary is a project of YPSA ICT and Resource Center on Disability (IRCD), supported by a2i. It works to make dictionary and reading materials accessible to people with visual, print, and learning disabilities, including for offline use.</p>\n<p>Converted into MDX by <a href="http://nazmul-nhb.vercel.app/">Nazmul Hassan</a></p>`,
		"utf8",
	);

	const { outputPath, count, aliasCount } = await estimator(
		writeDictionaryTxt(dictionary),
		green.toANSI(`Generating ${dictionary.base} source`),
	);

	green.log(
		`✓ Generated ${outputPath} with ${count} lookup entries, including ${aliasCount} aliases.`,
	);

	await estimator(
		packMdx(
			`BanglaAcademy/${dictionary.base}.mdx`,
			`BanglaAcademy/${dictionary.base}.txt`,
			`BanglaAcademy/${dictionary.base} title.html`,
			`BanglaAcademy/${dictionary.base} description.html`,
		),
		green.toANSI(`Packing ${dictionary.base}`),
	);
}
