// @ts-check

import { once } from "node:events";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { estimator } from "nhb-scripts";
import { green, MDX_DIR, ROOT_DIR } from "./constants.mjs";
import { ensureDir, packMdx } from "./utils.mjs";

const DICT_DIR = path.join(MDX_DIR, "BanglaAcademy");
const FONT_SOURCE = path.join(MDX_DIR, "Shobdo", "TiroBangla-Regular.ttf");
const dictionaries = [
	{
		source: path.join(ROOT_DIR, "data", "scraped", "bn-bn.json"),
		base: "BA Bangla-Bangla Dictionary",
		title: "BA Bangla-Bangla Dictionary",
		description:
			"A Bangla-Bangla dictionary based on Bangla Academy reference material, made available through Accessible Dictionary for clear and convenient Bengali word lookup.",
	},
	{
		source: path.join(ROOT_DIR, "data", "scraped", "bn-en.json"),
		base: "BA Bangla-English Dictionary",
		title: "BA Bangla-English Dictionary",
		description:
			"A Bangla-English dictionary based on Bangla Academy reference material, made available through Accessible Dictionary for clear and convenient English translations of Bengali words.",
	},
	{
		source: path.join(ROOT_DIR, "data", "scraped", "en-bn.json"),
		base: "BA English-Bangla Dictionary",
		title: "BA English-Bangla Dictionary",
		description:
			"An English-Bangla dictionary based on Bangla Academy reference material, made available through Accessible Dictionary for clear and convenient Bengali translations of English words.",
	},
];

/**
 * Write one dictionary source file in MDict's headword/HTML format.
 * @param {{source: string, base: string}} dictionary
 */
async function writeDictionaryTxt(dictionary) {
	const outputPath = path.join(DICT_DIR, `${dictionary.base}.txt`);
	const entries = JSON.parse(await fsp.readFile(dictionary.source, "utf8"));
	const stream = fs.createWriteStream(outputPath, { encoding: "utf8" });
	let count = 0;

	for (const entry of entries) {
		if (typeof entry?.word !== "string" || !entry.word.trim()) continue;
		if (typeof entry?.html !== "string" || !entry.html.trim()) continue;
		const headword = entry.word.trim().replace(/[\r\n]+/g, " ");
		const html = `<link rel="stylesheet" type="text/css" href="academy.css" /><div class="ba-entry">${entry.html}</div>`;
		if (!stream.write(`${headword}\n${html}\n</>\n`))
			await once(stream, "drain");
		count += 1;
	}

	await new Promise((resolve, reject) => {
		stream.once("error", reject);
		stream.end(resolve);
	});
	return { outputPath, count };
}

await ensureDir(DICT_DIR);
// await fsp.copyFile(FONT_SOURCE, path.join(DICT_DIR, "TiroBangla-Regular.ttf"));

for (const dictionary of dictionaries) {
	const titlePath = path.join(DICT_DIR, `${dictionary.base} title.html`);
	const descriptionPath = path.join(
		DICT_DIR,
		`${dictionary.base} description.html`,
	);
	await fsp.writeFile(titlePath, `${dictionary.title}\n`, "utf8");
	await fsp.writeFile(
		descriptionPath,
		`<p>${dictionary.description}</p><p>Accessible Dictionary is a project of YPSA ICT and Resource Center on Disability (IRCD), supported by a2i. It works to make dictionary and reading materials accessible to people with visual, print, and learning disabilities, including for offline use.</p>\n<p>Converted into MDX by <a href="http://nazmul-nhb.vercel.app/">Nazmul Hassan</a></p>`,
		"utf8",
	);

	// await fsp.copyFile(
	// 	path.join(DICT_DIR, "BanglaAcademy.png"),
	// 	path.join(DICT_DIR, `${dictionary.base}.png`),
	// );

	const { outputPath, count } = await estimator(
		writeDictionaryTxt(dictionary),
		green.toANSI(`Generating ${dictionary.base} source`),
	);

	green.log(`✓ Generated ${outputPath} with ${count} entries.`);

	await estimator(
		packMdx(
			`BanglaAcademy/${dictionary.base}.mdx`,
			`BanglaAcademy/${dictionary.base}.txt`,
			`BanglaAcademy/${dictionary.base} title.html`,
			`BanglaAcademy/${dictionary.base} description.html`,
		),
		green.toANSI(`Packing ${dictionary.base}`),
	);
}
