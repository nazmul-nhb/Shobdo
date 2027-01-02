// @ts-check

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import { estimator } from "nhb-scripts";
import { splitArray } from "toolbox-x";
import {
	isObjectWithProperties,
	isString,
	isValidArray,
} from "toolbox-x/guards";
import { green, ROOT_DIR, red } from "./constants.mjs";

const ENTRY_LIST_BASE =
	"https://www.ebanglalibrary.com/category/বাংলা-ডিকশনারি/চরিতাভিধান/";
const TOTAL_PAGES = 64;
const OUTPUT_PATH = path.join(
	ROOT_DIR,
	"data",
	"bn-lib-character-entries.json",
);
const STATE_PATH = path.join(
	ROOT_DIR,
	"data",
	"bn-lib-character-crawler-state.json",
);
const ENTRY_SELECTOR = ".entry-content.entry-content-single";
const WRITE_BATCH_SIZE = 50;
const CRAWL_CONCURRENCY = 5;
const REQUEST_DELAY_MS = 250;
const MAX_RETRIES = 4;

/** @typedef {{ url: string, word: string }} EntryLink */
/** @typedef {{ word: string, text: string, html: string }} DictionaryEntry */
/**
 * @typedef {object} CrawlerState
 * @property {EntryLink[]} discoveredLinks Every entry URL found in archive pages.
 * @property {string[]} indexedPages Archive page URLs already parsed.
 * @property {string[]} crawledLinks Entry URLs successfully saved to output.
 * @property {string[]} failedLinks Entry URLs that failed their last request.
 * @property {number} totalPages Archive page count.
 * @property {boolean} indexComplete Whether all archive pages were parsed.
 * @property {string} phase Current crawler phase.
 * @property {string} updatedAt Last successful state write time.
 */

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @param {string} value */
function cleanText(value) {
	return value
		.replace(/\u00a0/g, " ")
		.replace(/[\t\r ]+/g, " ")
		.replace(/ *\n */g, "\n")
		.trim();
}

/** @param {string} url @returns {Promise<string>} */
async function fetchHtml(url) {
	/** @type {unknown} */ let lastError;
	for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
		try {
			if (REQUEST_DELAY_MS) await sleep(REQUEST_DELAY_MS);
			const response = await fetch(url, {
				headers: {
					"user-agent": "Shobdo dictionary research crawler/1.0",
					accept: "text/html,application/xhtml+xml",
				},
			});
			if (response.ok) return await response.text();
			const error = new Error(`HTTP ${response.status} for ${url}`);
			if (response.status < 500 && response.status !== 429) throw error;
			lastError = error;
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

/** @returns {CrawlerState} */
function emptyState() {
	return {
		discoveredLinks: [],
		indexedPages: [],
		crawledLinks: [],
		failedLinks: [],
		totalPages: 0,
		indexComplete: false,
		phase: "indexing",
		updatedAt: new Date(0).toISOString(),
	};
}

/** @returns {Promise<CrawlerState>} */
async function loadState() {
	try {
		const value = /** @type {unknown} */ (
			JSON.parse(await readFile(STATE_PATH, "utf8"))
		);
		if (!isObjectWithProperties(value, {}))
			throw new Error("invalid state shape");
		const raw = /** @type {Partial<CrawlerState>} */ (value);
		const state = emptyState();
		if (isValidArray(raw.discoveredLinks)) {
			state.discoveredLinks = raw.discoveredLinks.filter((link) =>
				isObjectWithProperties(link, {
					url: isString,
					word: isString,
				}),
			);
		}
		if (isValidArray(raw.indexedPages))
			state.indexedPages = raw.indexedPages.filter(isString);
		if (isValidArray(raw.crawledLinks))
			state.crawledLinks = raw.crawledLinks.filter(isString);
		if (isValidArray(raw.failedLinks))
			state.failedLinks = raw.failedLinks.filter(isString);
		if (typeof raw.totalPages === "number") state.totalPages = raw.totalPages;
		if (typeof raw.indexComplete === "boolean")
			state.indexComplete = raw.indexComplete;
		if (isString(raw.phase)) state.phase = raw.phase;
		if (isString(raw.updatedAt)) state.updatedAt = raw.updatedAt;
		return state;
	} catch (error) {
		if (isObjectWithProperties(error, { code: (value) => value === "ENOENT" }))
			return emptyState();
		throw error;
	}
}

/** @param {CrawlerState} state @returns {Promise<void>} */
async function saveState(state) {
	await mkdir(path.dirname(STATE_PATH), { recursive: true });
	state.updatedAt = new Date().toISOString();
	const temporaryPath = `${STATE_PATH}.tmp`;
	await writeFile(temporaryPath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
	await rename(temporaryPath, STATE_PATH);
}

/** @returns {Promise<DictionaryEntry[]>} */
async function loadEntries() {
	try {
		const value = /** @type {unknown} */ (
			JSON.parse(await readFile(OUTPUT_PATH, "utf8"))
		);
		if (!isValidArray(value))
			throw new Error(`${OUTPUT_PATH} must be a JSON array`);
		return /** @type {DictionaryEntry[]} */ (value);
	} catch (error) {
		if (isObjectWithProperties(error, { code: (value) => value === "ENOENT" }))
			return [];
		throw error;
	}
}

/** @param {DictionaryEntry[]} entries @returns {Promise<void>} */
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

/** @param {CrawlerState} state @returns {Promise<void>} */
async function discoverLinks(state) {
	if (state.indexComplete) {
		green.log(
			`[INDEX] Resuming with ${state.discoveredLinks.length} discovered links`,
		);
		return;
	}

	const firstPageHtml = await fetchHtml(ENTRY_LIST_BASE);
	state.totalPages = TOTAL_PAGES;
	const indexedPages = new Set(state.indexedPages);
	const discovered = new Set(state.discoveredLinks.map(({ url }) => url));
	const pageUrls = Array.from({ length: state.totalPages }, (_, index) =>
		index === 0 ? ENTRY_LIST_BASE : `${ENTRY_LIST_BASE}page/${index + 1}/`,
	);
	const pendingPages = pageUrls.filter((url) => !indexedPages.has(url));

	for (const pageUrl of pendingPages) {
		const pageHtml =
			pageUrl === ENTRY_LIST_BASE ? firstPageHtml : await fetchHtml(pageUrl);
		for (const link of getEntryLinks(pageHtml, pageUrl)) {
			if (discovered.has(link.url)) continue;
			discovered.add(link.url);
			state.discoveredLinks.push(link);
		}
		indexedPages.add(pageUrl);
		state.indexedPages = [...indexedPages];
		state.phase = "indexing";
		await saveState(state);
	}
	state.indexComplete = true;
	state.phase = "crawling";
	await saveState(state);
	green.log(
		`[INDEX] Discovered ${state.discoveredLinks.length} links across ${state.totalPages} pages`,
	);
}

/** @param {number} seconds @returns {string} */
function formatEta(seconds) {
	return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}

async function main() {
	const state = await loadState();
	const entries = await loadEntries();
	await estimator(
		discoverLinks(state),
		green.toANSI(`[INDEX] Listing entries from (${TOTAL_PAGES} pages)`),
	);

	const crawled = new Set(state.crawledLinks);
	const savedCounts = new Map();
	for (const entry of entries)
		savedCounts.set(entry.word, (savedCounts.get(entry.word) ?? 0) + 1);
	const discoveredCounts = new Map();
	for (const link of state.discoveredLinks) {
		const occurrence = (discoveredCounts.get(link.word) ?? 0) + 1;
		discoveredCounts.set(link.word, occurrence);
		if (occurrence <= (savedCounts.get(link.word) ?? 0)) crawled.add(link.url);
	}
	state.crawledLinks = [...crawled];
	state.failedLinks = state.failedLinks.filter((url) => !crawled.has(url));
	const pendingLinks = state.discoveredLinks.filter(
		(link) => !crawled.has(link.url),
	);
	state.phase = pendingLinks.length ? "crawling" : "complete";
	await saveState(state);
	green.log(
		`[START] ${entries.length} saved; ${pendingLinks.length} link(s) left to crawl`,
	);

	const batches = splitArray(pendingLinks, CRAWL_CONCURRENCY);
	const startedAt = Date.now();
	let processed = 0;
	let failed = 0;
	let savedSinceWrite = 0;
	/** @type {string[]} */ const linksSinceWrite = [];
	for (const batch of batches) {
		const elapsedSeconds = (Date.now() - startedAt) / 1000;
		const rate = processed > 0 ? processed / elapsedSeconds : CRAWL_CONCURRENCY;
		const projectedProcessed = Math.min(
			pendingLinks.length,
			processed + batch.length,
		);
		const etaSeconds = Math.ceil(
			(pendingLinks.length - projectedProcessed) / rate,
		);
		const progressMessage = green.toANSI(
			`[PROGRESS] ${projectedProcessed}/${pendingLinks.length}; ${entries.length} saved; ${failed} failed; ETA ${formatEta(etaSeconds)}`,
		);
		await estimator(
			(async () => {
				const results = await Promise.allSettled(
					batch.map(async (link) => {
						const entry = parseEntry(await fetchHtml(link.url), link.word);
						if (!entry) throw new Error("entry content is empty or missing");
						return { link, entry };
					}),
				);
				for (let index = 0; index < results.length; index += 1) {
					const result = results[index];
					const link = batch[index];
					if (result.status === "fulfilled") {
						entries.push(result.value.entry);
						linksSinceWrite.push(link.url);
						state.failedLinks = state.failedLinks.filter(
							(url) => url !== link.url,
						);
						savedSinceWrite += 1;
					} else {
						failed += 1;
						if (!state.failedLinks.includes(link.url))
							state.failedLinks.push(link.url);
						red.log(`[FAILED] ${link.url}: ${String(result.reason)}`);
					}
					processed += 1;
				}
				if (
					savedSinceWrite >= WRITE_BATCH_SIZE ||
					processed === pendingLinks.length
				) {
					await saveEntries(entries);
					for (const url of linksSinceWrite) crawled.add(url);
					linksSinceWrite.length = 0;
					savedSinceWrite = 0;
				}
				state.crawledLinks = [...crawled];
				state.phase =
					processed === pendingLinks.length ? "complete" : "crawling";
				await saveState(state);
			})(),
			progressMessage,
		);
	}

	state.phase = state.failedLinks.length ? "complete-with-errors" : "complete";
	state.crawledLinks = [...crawled];
	await saveState(state);
	green.log(
		`[DONE] ${entries.length} entries saved; ${state.crawledLinks.length}/${state.discoveredLinks.length} links crawled; ${state.failedLinks.length} retryable failures`,
	);
}

await main();
