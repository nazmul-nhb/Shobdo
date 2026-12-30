/**
 * @typedef {{ count: number, data: string[] }} WordListResponse
 * @typedef {Record<string, unknown> & { word: string }} DictionaryEntry
 */

const ACCESS_TOKEN =
	"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJuYXptdWxuaGIwMDdAeWFob28uY29tIiwiZXhwIjoxNzk4NjAyNzI3fQ.eqfkqvDQFLEgGeynGpuwWri9Wqmd4BJuMMZwMwSWd-Y";

const BASE_URL = "https://corpus.bangla.gov.bd/crawler-service/bdlexicon";

const headers = {
	Accept: "application/json",
	Authorization: `Bearer ${ACCESS_TOKEN}`,
};

const MAX_RESULTS = 10;
const CONCURRENCY = 3;
const DELAY = 150;

const words = new Set();
const visited = new Set();
const entries = new Map();

const queue = [];

// Bengali Unicode block.
const characters = Array.from({ length: 0x80 }, (_, index) =>
	String.fromCodePoint(0x0980 + index),
);

/**
 * Delay execution.
 *
 * @param {number} ms
 * @returns {Promise<void>}
 */
function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * @param {string} prefix
 * @returns {Promise<WordListResponse | null>}
 */
async function fetchWords(prefix) {
	const url = new URL(`${BASE_URL}/word_list`);
	url.searchParams.set("search_key", prefix);

	const response = await fetch(url, {
		method: "GET",
		headers,
		credentials: "include",
	});

	const body = await response.text();

	if (response.status === 429) {
		throw new Error(`Rate limited: ${prefix}`);
	}

	if (!response.ok) {
		throw new Error(`HTTP ${response.status}: ${prefix} - ${body}`);
	}

	if (!body.trim()) {
		console.warn(`[EMPTY RESPONSE] ${prefix}`);
		return null;
	}

	try {
		return JSON.parse(body);
	} catch {
		console.warn(`[INVALID JSON] ${prefix}`, body);
		return null;
	}
}

/**
 * Fetch a complete dictionary entry.
 *
 * @param {string} word
 * @returns {Promise<DictionaryEntry>}
 */
async function fetchEntry(word) {
	const url = new URL(`${BASE_URL}/get_one`);
	url.searchParams.set("word", word);

	const response = await fetch(url, {
		method: "GET",
		headers,
		credentials: "include",
	});

	if (!response.ok) {
		throw new Error(`Entry HTTP ${response.status}: ${word}`);
	}

	return response.json();
}

/**
 * @param {string} prefix
 */
async function crawl(prefix) {
	if (visited.has(prefix)) return;

	visited.add(prefix);

	const result = await fetchWords(prefix);

	if (!result) return;

	const data = result.data ?? [];

	for (const word of data) {
		words.add(word);
	}

	console.log(
		`[WORDS] ${prefix} | Count: ${result.count} | Received: ${data.length} | Total: ${words.size}`,
	);

	// Always subdivide when the result reaches the API limit.
	if (data.length >= MAX_RESULTS) {
		for (const character of characters) {
			queue.push(prefix + character);
		}
	}
}
/**
 * Run the word discovery crawler.
 *
 * @returns {Promise<void>}
 */
async function discoverWords() {
	// Start with every Bengali Unicode character.
	queue.push(...characters);

	while (queue.length > 0) {
		const batch = queue.splice(0, CONCURRENCY);

		await Promise.all(batch.map(crawl));

		await sleep(DELAY);
	}

	console.log(`[WORDS] Discovery complete: ${words.size} words`);
}

/**
 * Fetch all dictionary entries.
 *
 * @returns {Promise<void>}
 */
async function fetchAllEntries() {
	const wordList = [...words].sort((a, b) => a.localeCompare(b, "bn"));

	let completed = 0;
	const failed = [];

	for (let index = 0; index < wordList.length; index += CONCURRENCY) {
		const batch = wordList.slice(index, index + CONCURRENCY);

		const results = await Promise.allSettled(
			batch.map(async (word) => {
				const entry = await fetchEntry(word);
				entries.set(word, entry);
				completed++;

				console.log(`[ENTRIES] ${completed}/${wordList.length} | ${word}`);
			}),
		);

		results.forEach((result, batchIndex) => {
			if (result.status === "rejected") {
				failed.push({
					word: batch[batchIndex],
					error: String(result.reason),
				});
			}
		});

		await sleep(DELAY);
	}

	console.log(`[ENTRIES] Completed: ${completed}`);
	console.log(`[ENTRIES] Failed: ${failed.length}`);

	return failed;
}

/**
 * Download a text file.
 *
 * @param {string} filename
 * @param {string} content
 * @param {string} type
 */
function downloadFile(filename, content, type) {
	const blob = new Blob([content], { type });
	const url = URL.createObjectURL(blob);

	const link = document.createElement("a");
	link.href = url;
	link.download = filename;

	document.body.appendChild(link);
	link.click();
	link.remove();

	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Run the complete crawler.
 */
async function runCrawler() {
	console.log("Starting BdLexicon crawler...");

	// Step 1: Discover all words.
	await discoverWords();

	// Step 2: Download word list.
	const wordList = [...words].sort((a, b) => a.localeCompare(b, "bn"));

	downloadFile(
		"bdlexicon-words.txt",
		wordList.join("\n"),
		"text/plain;charset=utf-8",
	);

	// Step 3: Fetch complete dictionary entries.
	const failed = await fetchAllEntries();

	// Step 4: Download dictionary data as JSONL.
	const jsonl = [...entries.values()]
		.map((entry) => JSON.stringify(entry))
		.join("\n");

	downloadFile("bdlexicon.jsonl", jsonl, "application/x-ndjson;charset=utf-8");

	// Step 5: Download failed words for retry.
	if (failed.length > 0) {
		downloadFile(
			"bdlexicon-failed.json",
			JSON.stringify(failed, null, 2),
			"application/json;charset=utf-8",
		);
	}

	console.log("========== CRAWLER SUMMARY ==========");
	console.log("Discovered words:", words.size);
	console.log("Downloaded entries:", entries.size);
	console.log("Failed entries:", failed.length);
	console.log("=====================================");

	return {
		words: wordList,
		entries: [...entries.values()],
		failed,
	};
}

const result = await runCrawler();

console.log(result);
