// @ts-check
import "./index.d.ts";

// import fs from "node:fs";
// import path from "node:path";
import dictionary from "bn-en-dictionary";
import dict2 from "../data/BengaliDictionary.json" with { type: "json" };
import dict from "../data/dictionary.json" with { type: "json" };
import { buildUrls } from "./utils.mjs";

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
console.log(dictionary.translate("man"));

// fs.writeFileSync(
// 	path.join(ROOT_DIR, "data", "bn_en_dictionary.json"),
// 	JSON.stringify(dictionary.dictionary, null, 2),
// 	"utf8",
// );

console.log(prepareDict2(dict2).length);
