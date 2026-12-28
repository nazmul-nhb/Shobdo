// @ts-check
import "./index.d.ts";

import dict from "../data/dictionary.json" with { type: "json" };

/**
 *
 * @param {Array<Word>} dictionary
 */
function prepareDict(dictionary) {
	console.log(
		dictionary.filter((entry) => entry?.examples && entry.examples.length > 0),
	);
}

prepareDict(dict);
