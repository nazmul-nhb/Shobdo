// @ts-check
import "./index.d.ts";

import { readFile } from "node:fs/promises";
import path from "node:path";
import dict2 from "../data/BengaliDictionary.json" with { type: "json" };
import dict from "../data/dictionary.json" with { type: "json" };
import { ROOT_DIR } from "./constants.mjs";
import { buildUrls } from "./utils.mjs";

const STATE_FILE = path.join(ROOT_DIR, "data/bdlexicon-node-state.json");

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

const keys = Object.keys(state);

console.log(keys.map((key) => ({ [key]: state[key].length })));

// const entries = await readExistingEntries();

// console.log(entries.length);
