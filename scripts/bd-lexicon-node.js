import { copyFile, open, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { green, red } from "./constants.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WORDS_FILE = path.join(ROOT, "data/bdlexicon-words-18733.txt");
const ENTRIES_FILE = path.join(ROOT, "data/bdlexicon-entries.json");
const STATE_FILE = path.join(ROOT, "data/bdlexicon-node-state.json");
const BASE_URL = "https://corpus.bangla.gov.bd/crawler-service/bdlexicon";
const TOKEN =
	"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJuYXptdWxuaGIwMDdAeWFob28uY29tIiwiZXhwIjoxNzk4NjYxOTIxfQ.5ihKVWygwNBZwi2it7XM03CfjW-2D-yEMDbOM4kgZHk";

const MAX_RESULTS = 10;
const RESUME_AFTER_PREFIX = "পরিকা";
const CONFIRMED_VISITED_PREFIXES = new Set([
	"পত্রি",
	"পত্রে",
	"পরিকর",
	"পরিকল",
	"পরিকা",
]);
const WORD_WRITE_BATCH = 100;
const ENTRY_WRITE_BATCH = 50;
const CONCURRENCY = 10;
const DELAY_MS = 150;
const MAX_RETRIES = 5;

const characters = Array.from({ length: 0x80 }, (_, i) =>
	String.fromCodePoint(0x0980 + i),
);

// function positiveInt(value, fallback) {
// 	const number = Number(value);
// 	return Number.isInteger(number) && number > 0 ? number : fallback;
// }

function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

function requestUrl(endpoint, parameter, value) {
	const url = new URL(`${BASE_URL}/${endpoint}`);
	url.searchParams.set(parameter, value);
	return url;
}

async function fetchJson(endpoint, parameter, value) {
	let lastError;
	for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
		try {
			const response = await fetch(requestUrl(endpoint, parameter, value), {
				headers: {
					Accept: "application/json",
					...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
				},
			});
			const body = await response.text();
			if (!response.ok) {
				const error = new Error(
					`HTTP ${response.status} for ${value}: ${body.slice(0, 300)}`,
				);
				if (response.status < 500 && response.status !== 429) throw error;
				lastError = error;
			} else {
				if (!body.trim()) {
					red.log(
						`[EMPTY RESPONSE] ${endpoint} ${value}; treating as no results`,
					);
					return null;
				}
				return JSON.parse(body);
			}
		} catch (error) {
			lastError = error;
		}

		if (attempt < MAX_RETRIES) {
			const wait = Math.min(30_000, DELAY_MS * 2 ** attempt);
			red.log(`[RETRY] ${value} in ${wait}ms (${attempt + 1}/${MAX_RETRIES})`);
			await sleep(wait);
		}
	}
	throw lastError;
}

async function saveState(state) {
	const temporary = `${STATE_FILE}.tmp`;
	await writeFile(temporary, JSON.stringify(state), "utf8");
	await rename(temporary, STATE_FILE);
}

async function readSeedWords() {
	const text = await readFile(WORDS_FILE, "utf8");
	return new Set(
		text
			.split(/\r?\n/u)
			.map((word) => word.trim())
			.filter(Boolean),
	);
}

function comparePrefixes(a, b) {
	return a < b ? -1 : a > b ? 1 : 0;
}

function buildResumeQueue(words, visited = []) {
	const prefixCounts = new Map();
	for (const word of words) {
		const chars = Array.from(word);
		for (let length = 1; length <= Math.min(5, chars.length); length++) {
			const prefix = chars.slice(0, length).join("");
			prefixCounts.set(prefix, (prefixCounts.get(prefix) ?? 0) + 1);
		}
	}

	const visitedSet = new Set(visited);
	for (const prefix of CONFIRMED_VISITED_PREFIXES) visitedSet.add(prefix);
	const pendingDepthFive = new Set();
	const pendingDepthSix = new Set();
	for (const [prefix, count] of prefixCounts) {
		if (count < MAX_RESULTS) continue;
		const length = Array.from(prefix).length;
		if (length === 4) {
			for (const character of characters) {
				const child = prefix + character;
				if (comparePrefixes(child, RESUME_AFTER_PREFIX) > 0) {
					pendingDepthFive.add(child);
				}
			}
		} else if (
			length === 5 &&
			(comparePrefixes(prefix, RESUME_AFTER_PREFIX) <= 0 ||
				CONFIRMED_VISITED_PREFIXES.has(prefix))
		) {
			for (const character of characters) {
				pendingDepthSix.add(prefix + character);
			}
		}
	}

	return [...pendingDepthFive, ...pendingDepthSix]
		.filter((prefix) => !visitedSet.has(prefix))
		.sort((a, b) => {
			const lengthOrder = Array.from(a).length - Array.from(b).length;
			return lengthOrder || comparePrefixes(a, b);
		});
}

async function loadState(seedWords) {
	try {
		const state = JSON.parse(await readFile(STATE_FILE, "utf8"));
		if (!Array.isArray(state.queue) || !Array.isArray(state.visited)) {
			throw new Error("invalid state shape");
		}
		if (state.resumeAfterPrefix !== RESUME_AFTER_PREFIX) {
			green.log(
				`[RESUME] Rebuilding frontier after ${RESUME_AFTER_PREFIX} from the saved word list`,
			);
			state.queue = buildResumeQueue(seedWords, state.visited);
			state.resumeAfterPrefix = RESUME_AFTER_PREFIX;
		}
		state.seedWords = Array.isArray(state.seedWords)
			? state.seedWords
			: [...seedWords];
		state.queue = state.queue.filter(
			(prefix) => !state.visited.includes(prefix),
		);
		return state;
	} catch (error) {
		if (error.code !== "ENOENT") {
			red.log(
				`[STATE] Could not load state (${error.message}); starting discovery again.`,
			);
		}
		return {
			queue: buildResumeQueue(seedWords),
			visited: [],
			seedWords: [...seedWords],
			failedEntries: [],
			resumeAfterPrefix: RESUME_AFTER_PREFIX,
		};
	}
}

async function appendWords(words) {
	if (words.length === 0) return;
	const handle = await open(WORDS_FILE, "a+");
	try {
		const stat = await handle.stat();
		let separator = "";
		if (stat.size > 0) {
			const last = Buffer.alloc(1);
			await handle.read(last, 0, 1, stat.size - 1);
			if (last.toString() !== "\n") separator = "\n";
		}
		await handle.write(`${separator}${words.join("\n")}\n`, null, "utf8");
	} finally {
		await handle.close();
	}
}

async function discoverWords(state, knownWords) {
	const visited = new Set(state.visited);
	const queued = new Set(state.queue);
	const pendingWords = [];
	let prefixesSinceCheckpoint = 0;

	while (state.queue.length > 0) {
		const batch = state.queue.splice(0, CONCURRENCY);
		for (const prefix of batch) queued.delete(prefix);

		const results = await Promise.allSettled(
			batch.map(async (prefix) => {
				const result = await fetchJson("word_list", "search_key", prefix);
				const data = Array.isArray(result?.data) ? result.data : [];
				for (const word of data) {
					if (typeof word !== "string" || knownWords.has(word)) continue;
					knownWords.add(word);
					pendingWords.push(word);
				}
				if (data.length >= MAX_RESULTS) {
					for (const character of characters) {
						const child = prefix + character;
						if (!visited.has(child) && !queued.has(child)) {
							state.queue.push(child);
							queued.add(child);
						}
					}
				}
				green.log(
					`[WORDS] ${prefix} | Count: ${result?.count ?? "?"} | Received: ${data.length} | Total: ${knownWords.size}`,
				);
				return prefix;
			}),
		);

		for (let i = 0; i < results.length; i++) {
			const result = results[i];
			if (result.status === "fulfilled") {
				visited.add(result.value);
			} else {
				const prefix = batch[i];
				state.queue.push(prefix);
				queued.add(prefix);
				red.log(`[WORDS ERROR] ${prefix}: ${result.reason}`);
			}
		}
		prefixesSinceCheckpoint += batch.length;

		if (pendingWords.length >= WORD_WRITE_BATCH) {
			const toWrite = pendingWords.splice(0, pendingWords.length);
			await appendWords(toWrite);
			green.log(`[WORDS] Appended ${toWrite.length}; total ${knownWords.size}`);
		}
		if (prefixesSinceCheckpoint >= 500 || state.queue.length === 0) {
			if (pendingWords.length) {
				const toWrite = pendingWords.splice(0, pendingWords.length);
				await appendWords(toWrite);
				green.log(
					`[WORDS] Appended ${toWrite.length}; total ${knownWords.size}`,
				);
			}
			state.visited = [...visited];
			await saveState(state);
			prefixesSinceCheckpoint = 0;
		}
		if (state.queue.length > 0) await sleep(DELAY_MS);
	}
	state.visited = [...visited];
	await saveState(state);
}

async function readExistingEntries() {
	try {
		const entries = JSON.parse(await readFile(ENTRIES_FILE, "utf8"));
		if (!Array.isArray(entries))
			throw new Error(`${ENTRIES_FILE} must contain a JSON array`);

		// console.dir(entries.length);

		return entries;
	} catch (error) {
		if (error.code === "ENOENT") return [];
		throw error;
	}
}

async function initializeEntriesFile() {
	try {
		await writeFile(ENTRIES_FILE, "[]", { flag: "wx" });
	} catch (error) {
		if (error.code !== "EEXIST") throw error;
	}
}

async function appendJsonBatch(batch) {
	const temporary = `${ENTRIES_FILE}.tmp`;
	await copyFile(ENTRIES_FILE, temporary);
	const file = await open(temporary, "r+");
	try {
		const stat = await file.stat();
		if (stat.size === 0) {
			await file.write(
				`[\n${batch.map((entry) => JSON.stringify(entry)).join(",\n")}\n]`,
				0,
				"utf8",
			);
		} else {
			const last = Buffer.alloc(1);
			await file.read(last, 0, 1, stat.size - 1);
			if (last.toString() !== "]")
				throw new Error(
					`${ENTRIES_FILE} does not end with a JSON array terminator`,
				);
			const body = batch.map((entry) => JSON.stringify(entry)).join(",\n");
			const prefix = stat.size > 2 ? ",\n" : "\n";
			await file.truncate(stat.size - 1);
			await file.write(`${prefix}${body}\n]`, stat.size - 1, "utf8");
		}
		await file.sync();
	} finally {
		await file.close();
	}
	await rename(temporary, ENTRIES_FILE);
}

async function fetchEntries(words, state) {
	await initializeEntriesFile();
	const entries = await readExistingEntries();
	const completedWords = new Set(
		entries.map((entry) => entry?.word).filter(Boolean),
	);
	// The seed list only prevents duplicate word_list discovery. Every word in
	// that list still needs a get_one entry unless it is already in the JSON.
	const targets = words.filter((word) => !completedWords.has(word));
	const buffered = [];
	let savedThisRun = 0;
	const targetSet = new Set(targets);
	const failedEntries = new Set(
		(state.failedEntries ?? []).filter((word) => targetSet.has(word)),
	);
	state.entryPhase = "fetching";
	state.entryTargetCount = targets.length;
	state.entrySavedCount = completedWords.size;
	state.entryStartedAt ??= new Date().toISOString();
	await saveState(state);
	green.log(
		`[ENTRIES] Starting: ${targets.length} words missing from saved entries; output: ${ENTRIES_FILE}`,
	);

	for (let i = 0; i < targets.length; i += CONCURRENCY) {
		const batch = targets.slice(i, i + CONCURRENCY);
		const results = await Promise.allSettled(
			batch.map((word) => fetchJson("get_one", "word", word)),
		);
		for (let j = 0; j < results.length; j++) {
			const result = results[j];
			if (result.status === "fulfilled") {
				const entry = result.value;
				if (entry && typeof entry === "object") {
					buffered.push(entry);
					completedWords.add(batch[j]);
					failedEntries.delete(batch[j]);
					savedThisRun++;
					green.log(`[ENTRIES] ${completedWords.size} | ${batch[j]}`);
				} else {
					failedEntries.add(batch[j]);
					red.log(`[EMPTY ENTRY] ${batch[j]}; not retrying this request`);
				}
			} else {
				failedEntries.add(batch[j]);
				red.log(`[ENTRY ERROR] ${batch[j]}: ${result.reason}`);
			}
		}
		while (buffered.length >= ENTRY_WRITE_BATCH) {
			const toWrite = buffered.splice(0, ENTRY_WRITE_BATCH);
			await appendJsonBatch(toWrite);
			state.entrySavedCount += toWrite.length;
			state.failedEntries = [...failedEntries];
			await saveState(state);
		}
		await sleep(DELAY_MS);
	}
	if (buffered.length) {
		await appendJsonBatch(buffered);
		state.entrySavedCount += buffered.length;
		buffered.length = 0;
	}
	state.failedEntries = [...failedEntries];
	state.entryPhase =
		failedEntries.size > 0 ? "complete-with-errors" : "complete";
	state.entryFinishedAt = new Date().toISOString();
	await saveState(state);
	green.log(
		`[ENTRIES] New entries saved: ${savedThisRun}; failures recorded: ${failedEntries.size}`,
	);
}

async function main() {
	if (!TOKEN) {
		red.log(
			"[AUTH] BDLEXICON_ACCESS_TOKEN is not set; requests will be unauthenticated.",
		);
	}
	const seedWords = await readSeedWords();
	const state = await loadState(seedWords);
	const knownWords = new Set(seedWords);
	green.log(
		`[START] Seed words: ${seedWords.size}; resume after: ${RESUME_AFTER_PREFIX}; pending prefixes: ${state.queue.length}; visited: ${state.visited.length}`,
	);
	await discoverWords(state, knownWords);
	const allWords = [...knownWords];
	await fetchEntries(allWords, state);
	green.log(`[DONE] Words: ${knownWords.size}; entries file: ${ENTRIES_FILE}`);
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
