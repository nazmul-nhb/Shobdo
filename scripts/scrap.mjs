// @ts-check

import fsp from "node:fs/promises";
import path from "node:path";
import { extractKeys } from "toolbox-x";
import {
	banglaAlphabet,
	englishAlphabet,
	green,
	ROOT_DIR,
	sampleUrls,
} from "./constants.mjs";

const OUTPUT_DIR = path.join(ROOT_DIR, "data", "scraped");
const CONCURRENCY = 4;
const REQUEST_DELAY_MS = 150;

const TYPES = extractKeys(sampleUrls);

/**
 * Decode the entities commonly used in the dictionary pages.
 * @param {string} value
 */
function decodeEntities(value) {
	return value.replace(
		/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,
		(entity, key) => {
			const name = String(key).toLowerCase();
			if (name.startsWith("#x"))
				return String.fromCodePoint(Number.parseInt(name.slice(2), 16));
			if (name.startsWith("#"))
				return String.fromCodePoint(Number.parseInt(name.slice(1), 10));
			return (
				{ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }[name] ??
				entity
			);
		},
	);
}

/**
 * Convert a fragment to readable text and normalize spacing.
 * @param {string} html
 */
function toText(html) {
	return decodeEntities(
		html
			.replace(/<input\b[^>]*>/gi, " ")
			.replace(/<br\s*\/?\s*>/gi, " ")
			.replace(/<\/(?:p|div|li|h[1-6])\s*>/gi, " ")
			.replace(/<[^>]*>/g, " "),
	)
		.replace(/[\u00a0\s]+/g, " ")
		.trim();
}

/**
 * Extract the word entries from one dictionary response page.
 * @param {string} html
 */
function parsePage(html) {
	const article = html.match(
		/<article\b[^>]*class=["'][^"']*dicDisplay[^"']*["'][^>]*>([\s\S]*?)<\/article\s*>/i,
	)?.[1];
	if (!article)
		throw new Error("Could not find the dictionary article in the response");
	const list = article.match(/<ul\b[^>]*>([\s\S]*?)<\/ul\s*>/i)?.[1];
	if (!list)
		throw new Error("Could not find the dictionary entry list in the response");

	/** @type {Array<{word: string, definition: string, html: string}>} */
	const entries = [];
	for (const [, item] of list.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li\s*>/gi)) {
		const separator = item.match(
			/<span\b[^>]*class=["'][^"']*\bseparator(?:-2)?\b[^"']*["'][^>]*>([\s\S]*?)<\/span\s*>/i,
		);
		if (!separator) continue;

		const audioWord = separator[1].match(/\bdata-speak=["']([^"']*)["']/i)?.[1];
		const word = toText(audioWord ? decodeEntities(audioWord) : separator[1]);
		const definitionHtml = item
			.replace(separator[0], " ")
			.replace(
				/<span\b[^>]*class=["'][^"']*\bsr-only\b[^"']*["'][^>]*>[\s\S]*?<\/span\s*>/gi,
				" ",
			);
		const definition = toText(definitionHtml);
		const cleanHtml = item
			.replace(
				/<span\b[^>]*class=["'][^"']*\bsr-only\b[^"']*["'][^>]*>[\s\S]*?<\/span\s*>/gi,
				"",
			)
			.replace(
				/<input\b(?=[^>]*(?:class=["'][^"']*audioIcon|title=["']Pronounce word))[^>]*>/gi,
				"",
			)
			.replace(/^\s*/, "<div>")
			.replace(/\s*$/, "</div>");
		if (word && definition) entries.push({ word, definition, html: cleanHtml });
	}
	return entries;
}

/**
 * Read the last pagination link from the first page.
 * @param {string} html
 */
function getLastPage(html) {
	const label = html.match(/aria-label=["']Last Page\s+(\d+)["']/i)?.[1];
	const pagination =
		html.match(
			/<nav\b[^>]*id=["']pagination["'][^>]*>([\s\S]*?)<\/nav\s*>/i,
		)?.[1] ?? "";
	const items = [...pagination.matchAll(/<li\b[^>]*>[\s\S]*?<\/li\s*>/gi)];
	if (items.length === 0) return 1;
	const lastItem = items.at(-1)?.[0] ?? "";
	const previousSibling = /Previous page/i.test(lastItem)
		? items.at(-2)?.[0]
		: undefined;
	const siblingPage = previousSibling?.match(/\bpage=(\d+)/i)?.[1]
		?? previousSibling?.match(/>\s*(\d+)\s*<\/a\s*>/i)?.[1];
	const page = label ?? siblingPage;
	if (!page) {
		const disabledNext = html.match(
			/<div\b[^>]*id=["']topPagination["'][^>]*>([\s\S]*?)<\/div\s*>/i,
		)?.[1];
		if (disabledNext && /<a\b[^>]*class=["'][^"']*\bdisable\b[^"']*["'][^>]*>\s*পরের পৃষ্ঠা\s*<\/a>/i.test(disabledNext)) {
			return 1;
		}
		throw new Error("Could not determine the last page from pagination");
	}
	return Number(page);
}

/** @param {number} ms */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Fetch a page with a small delay and retry transient errors.
 * @param {string} url
 */
async function fetchPage(url) {
	let lastError;
	for (let attempt = 1; attempt <= 3; attempt += 1) {
		try {
			await wait(REQUEST_DELAY_MS);
			const response = await fetch(url, {
				headers: {
					"user-agent":
						"Dictionary data collector (open government dictionary)",
				},
			});
			if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
			return await response.text();
		} catch (error) {
			lastError = error;
			if (attempt < 3) await wait(attempt * 1000);
		}
	}
	throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * Process page jobs with a bounded number of workers.
 * @template T
 * @param {Array<T>} jobs
 * @param {(job: T) => Promise<void>} task
 */
async function runPool(jobs, task) {
	let next = 0;
	await Promise.all(
		Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, async () => {
			while (next < jobs.length) {
				const job = jobs[next++];
				if (job !== undefined) await task(job);
			}
		}),
	);
}

/**
 * Collect every letter for a dictionary direction.
 * @param {keyof typeof sampleUrls} type
 */
async function scrapeDictionary(type) {
	const alphabet = type.startsWith("bn") ? banglaAlphabet : englishAlphabet;
	const baseUrl = sampleUrls[type];
	/** @type {Map<string, {firstPage: string, lastPage: number}>} */
	const firstPages = new Map();

	await runPool(alphabet, async (letter) => {
		const url = new URL(baseUrl);
		url.searchParams.set("alp", letter);
		url.searchParams.set("page", "1");
		const html = await fetchPage(url.href);
		const lastPage = getLastPage(html);
		firstPages.set(letter, { firstPage: html, lastPage });
		green.log(`[${type}] ${letter}: ${lastPage} pages`);
	});

	const pageEntries = new Map();
	for (const [letter, data] of firstPages)
		pageEntries.set(`${letter}:1`, parsePage(data.firstPage));

	const jobs = [...firstPages].flatMap(([letter, data]) =>
		Array.from({ length: Math.max(0, data.lastPage - 1) }, (_, index) => ({
			letter,
			page: index + 2,
		})),
	);

	let completed = 0;
	await runPool(jobs, async ({ letter, page }) => {
		const url = new URL(baseUrl);
		url.searchParams.set("alp", letter);
		url.searchParams.set("page", String(page));
		pageEntries.set(`${letter}:${page}`, parsePage(await fetchPage(url.href)));
		completed += 1;
		if (completed % 100 === 0 || completed === jobs.length) {
			green.log(`[${type}] fetched ${completed}/${jobs.length} remaining pages`);
		}
	});

	const entries = [];
	for (const letter of alphabet) {
		const data = firstPages.get(letter);
		if (!data) continue;
		for (let page = 1; page <= data.lastPage; page += 1) {
			entries.push(...(pageEntries.get(`${letter}:${page}`) ?? []));
		}
	}
	const outputPath = path.join(OUTPUT_DIR, `${type.replace("_", "-")}.json`);
	await fsp.writeFile(
		outputPath,
		`${JSON.stringify(entries, null, 2)}\n`,
		"utf8",
	);
	green.log(
		`[${type}] saved ${entries.length} entries to ${path.relative(ROOT_DIR, outputPath)}`,
	);
}

await fsp.mkdir(OUTPUT_DIR, { recursive: true });
for (const type of TYPES) await scrapeDictionary(type);
