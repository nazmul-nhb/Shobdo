// @ts-check
import "./index.d.ts";

import dict from "../data/dictionary.json" with { type: "json" };
import { buildUrls } from "./utils.mjs";

/**
 *
 * @param {Array<Word>} dictionary
 */
function prepareDict(dictionary) {
	console.log(dictionary.filter((entry) => entry?.examples).length);
}

prepareDict(dict);

console.log(buildUrls("bn_bn"));
