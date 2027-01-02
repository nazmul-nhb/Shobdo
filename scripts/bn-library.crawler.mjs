// @ts-check

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import { estimator } from "nhb-scripts";
import { isObjectWithProperties, isValidArray } from "toolbox-x/guards";
import { bnLibAlphabet, green, ROOT_DIR, red } from "./constants.mjs";

const OUTPUT_PATH = path.join(ROOT_DIR, "data", "bn-lib-entries.json");
const BASE_URL = "https://www.ebanglalibrary.com";
const DICTIONARY_URL = `${BASE_URL}/category/বাংলা-ডিকশনারি/বাংলা-অভিধান`;
const ENTRY_SELECTOR = ".entry-content.entry-content-single";
const WRITE_BATCH_SIZE = 50;
const CONCURRENCY = 6;
const REQUEST_DELAY_MS = 250;
const MAX_RETRIES = 4;

/** @typedef {{ word: string, text: string, html: string }} DictionaryEntry */
/** @typedef {{ url: string, word: string }} EntryLink */

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @param {string} value */
function cleanText(value) {
	return value
		.replace(/\u00a0/g, " ")
		.replace(/[\t\r\n ]+/g, " ")
		.trim();
}

/** @param {string} url */
async function fetchHtml(url) {
	/** @type {unknown} */ let lastError;
	for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
		try {
			if (REQUEST_DELAY_MS) await sleep(REQUEST_DELAY_MS);

			const response = await fetch(url, {
				headers: {
					"user-agent": "Dictionary research crawler/1.0",
					accept: "text/html,application/xhtml+xml",
				},
			});

			if (!response.ok) {
				const error = new Error(`HTTP ${response.status} for ${url}`);
				if (response.status < 500 && response.status !== 429) throw error;
				lastError = error;
			} else {
				return await response.text();
			}
		} catch (error) {
			lastError = error;
		}
		if (attempt < MAX_RETRIES) {
			const delay = Math.min(30_000, REQUEST_DELAY_MS * 2 ** attempt);
			red.log(`[RETRY] ${url} in ${delay}ms (${attempt}/${MAX_RETRIES})`);
			await sleep(delay);
		}
	}
	throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/** @param {string} html */
function getLastPage(html) {
	const $ = cheerio.load(html);
	let lastPage = 1;
	$(".archive-pagination a[href]").each((_, link) => {
		const href = $(link).attr("href");
		if (!href) return;
		const page = new URL(href, BASE_URL).pathname.match(
			/\/page\/(\d+)\/?$/u,
		)?.[1];
		if (page) lastPage = Math.max(lastPage, Number(page));
	});
	return lastPage;
}

/** @param {string} html @param {string} pageUrl @returns {EntryLink[]} */
function getEntryLinks(html, pageUrl) {
	const $ = cheerio.load(html);
	/** @type {EntryLink[]} */ const links = [];
	$("article.entry a.entry-title-link[href]").each((_, anchor) => {
		const href = $(anchor).attr("href");
		const word = cleanText($(anchor).text());
		if (href && word) links.push({ url: new URL(href, pageUrl).href, word });
	});

	return links;
}

/** @param {string} html @param {string} fallbackWord @returns {DictionaryEntry | null} */
function parseEntry(html, fallbackWord) {
	const $ = cheerio.load(html);
	const content = $(ENTRY_SELECTOR).first();
	if (!content.length) return null;
	const word =
		cleanText($("h1.page-header-title, h1.entry-title").first().text()) ||
		fallbackWord;
	content
		.find(
			[
				"script",
				"style",
				"button",
				"input",
				"iframe",
				"ins",
				"svg",
				"noscript",
				"[role='region']",
				".ebang-before-content",
				".ebang-random-paragraph",
				".ebang-entity-placement",
				".gas_fallback-ad_198998--placement_239508",
			].join(","),
		)
		.remove();
	content.find("*").each((_, element) => {
		const node = $(element);
		for (const attribute of Object.keys(element.attribs ?? {}))
			node.removeAttr(attribute);
		if (
			element.tagName !== "br" &&
			element.tagName !== "hr" &&
			!node.text().trim() &&
			node.children().length === 0
		)
			node.remove();
	});
	content.find("*").each((_, element) => {
		const node = $(element);
		if (
			element.tagName !== "br" &&
			element.tagName !== "hr" &&
			!node.text().trim() &&
			node.children().length === 0
		)
			node.remove();
	});
	content.find("br").replaceWith("\n");
	content.find("p, div, li, blockquote, h2, h3, h4").each((_, element) => {
		$(element).append("\n");
	});
	const text = content
		.text()
		.split("\n")
		.map(cleanText)
		.filter(Boolean)
		.join("\n");
	if (!word || !text) return null;
	return { word, text, html: content.html()?.trim() ?? "" };
}

/** @returns {Promise<DictionaryEntry[]>} */
async function loadExistingEntries() {
	try {
		const parsed = /** @type {unknown} */ (
			JSON.parse(await readFile(OUTPUT_PATH, "utf8"))
		);

		if (!isValidArray(parsed)) {
			throw new Error("output is not an array");
		}

		return parsed;
	} catch (error) {
		if (
			isObjectWithProperties(error, {
				code: (v) => v === "ENOENT",
			})
		) {
			return [];
		}

		throw error;
	}
}

/** @param {DictionaryEntry[]} entries */
async function saveEntries(entries) {
	await mkdir(path.dirname(OUTPUT_PATH), { recursive: true });

	const temporaryPath = `${OUTPUT_PATH}.tmp`;

	await writeFile(
		temporaryPath,
		`${JSON.stringify(entries, null, 2)}\n`,
		"utf8",
	);

	await rename(temporaryPath, OUTPUT_PATH);
}

/** @returns {Promise<EntryLink[]>} */
async function discoverEntries() {
	/** @type {EntryLink[]} */ const links = [];
	const seen = new Set();
	for (const letter of bnLibAlphabet) {
		const letterUrl = `${DICTIONARY_URL}/${encodeURIComponent(letter)}/`;
		const firstPageHtml = await fetchHtml(letterUrl);
		const lastPage = getLastPage(firstPageHtml);

		await estimator(
			(async () => {
				for (let page = 1; page <= lastPage; page += 1) {
					const pageUrl = page === 1 ? letterUrl : `${letterUrl}page/${page}/`;
					const html = page === 1 ? firstPageHtml : await fetchHtml(pageUrl);
					for (const link of getEntryLinks(html, pageUrl)) {
						if (seen.has(link.url)) continue;
						seen.add(link.url);
						links.push(link);
					}
				}
			})(),
			green.toANSI(`[INDEX] ${letter}: ${lastPage} page(s)`),
		);
	}

	return links;
}

async function main() {
	const entries = await loadExistingEntries();
	const links = await discoverEntries();

	const savedWordCounts = new Map();

	for (const { word } of entries)
		savedWordCounts.set(word, (savedWordCounts.get(word) ?? 0) + 1);

	const seenWordCounts = new Map();

	const pending = links.filter(({ word }) => {
		const occurrence = (seenWordCounts.get(word) ?? 0) + 1;
		seenWordCounts.set(word, occurrence);
		return occurrence > (savedWordCounts.get(word) ?? 0);
	});

	green.log(
		`[START] ${entries.length} saved; ${pending.length} entry page(s) queued`,
	);

	let cursor = 0;
	let savedSinceCheckpoint = 0;
	let processed = 0;
	let failed = 0;
	const startedAt = Date.now();
	let saveChain = Promise.resolve();
	const workers = Array.from(
		{ length: Math.min(CONCURRENCY, pending.length) },
		async () => {
			while (true) {
				const index = cursor++;
				if (index >= pending.length) return;
				const link = pending[index];
				try {
					const entry = parseEntry(await fetchHtml(link.url), link.word);
					if (entry) {
						entries.push(entry);
						savedSinceCheckpoint += 1;
					}
				} catch (error) {
					failed += 1;
					red.log(
						`[FAILED] ${link.url}: ${error instanceof Error ? error.message : String(error)}`,
					);
				}
				processed += 1;
				if (savedSinceCheckpoint >= WRITE_BATCH_SIZE) {
					savedSinceCheckpoint = 0;
					saveChain = saveChain.then(() => saveEntries(entries));
					await saveChain;
				}
				if (processed % 50 === 0 || processed === pending.length) {
					const rate = processed / ((Date.now() - startedAt) / 1000 || 1);
					const remaining = Math.ceil((pending.length - processed) / rate);
					green.log(
						`[PROGRESS] ${processed}/${pending.length}; ${entries.length} saved; ${failed} failed; ETA ${Math.floor(remaining / 3600)}h ${Math.floor((remaining % 3600) / 60)}m`,
					);
				}
			}
		},
	);
	await Promise.all(workers);
	if (savedSinceCheckpoint > 0 || entries.length > 0) {
		saveChain = saveChain.then(() => saveEntries(entries));
		await saveChain;
	}
	green.log(
		`[DONE] ${entries.length} entries saved to ${OUTPUT_PATH}; ${failed} failed`,
	);
}

await main();
