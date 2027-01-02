// @ts-check
/// <reference path="./index.d.ts" />

import { readFile } from "node:fs/promises";
import path from "node:path";
import { findMissingElements } from "toolbox-x";
import dict2 from "../data/BengaliDictionary.json" with { type: "json" };
import dict from "../data/dictionary.json" with { type: "json" };
import { banglaAlphabet, bnLibAlphabet, ROOT_DIR } from "./constants.mjs";
import { buildUrls } from "./utils.mjs";

const STATE_FILE = path.join(ROOT_DIR, "data/bdlexicon-node-state.json");
// const ENTRIES_FILE = path.join(ROOT_DIR, "data/bdlexicon-entries.json");

/**
 *
 * @param {Array<Word>} dic
 */
function prepareDict(dic) {
	console.log(dic.filter((entry) => entry?.examples).length);
	return dic;
}

/**
 * @param {Array<any>} dic
 * @returns {Array<Word2>}
 */
function prepareDict2(dic) {
	console.log(dic.filter((entry) => entry?.bn).length);
	return dic;
}

prepareDict(dict);

console.log(buildUrls("bn_bn").length);

console.log(prepareDict2(dict2).length);

const state = JSON.parse(await readFile(STATE_FILE, "utf8"));

console.log(
	Object.keys(state).map((key) => ({
		[key]: Array.isArray(state[key]) ? state[key].length : state[key],
	})),
);

// const entries = JSON.parse(await readFile(ENTRIES_FILE, "utf8"));

// console.log(entries.length);

console.log(findMissingElements(banglaAlphabet, bnLibAlphabet, "from-second"));

const BN_LIB_DICT = path.join(ROOT_DIR, "data", "bn-lib-entries.json");

/** @type {Array<{ word: string, text: string, html: string }>} */
const bnDictEntries = JSON.parse(await readFile(BN_LIB_DICT, "utf8"));

console.log(bnDictEntries.length);
