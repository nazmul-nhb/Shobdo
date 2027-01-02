// @ts-check
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Stylog } from "toolbox-x/stylog";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT_DIR = path.resolve(__dirname, "..");
export const SOURCE_FILE = path.join(ROOT_DIR, "data", "dictionary.json");
export const DIST_DIR = path.join(ROOT_DIR, "dist");

export const DIST_SUBDIRS = ["json", "csv", "xml", "sql"];

export const MDX_DIR = path.join(DIST_DIR, "mdx");

export const SHOBDO_MDX_DIR = path.join(MDX_DIR, "Shobdo");
export const SHOBDO_TXT = path.join(SHOBDO_MDX_DIR, "shobdo.txt");
export const SHOBDO_OUT_MDX = path.join(
	SHOBDO_MDX_DIR,
	"Shobdo Bangla Dictionary.mdx",
);
export const SHOBDO_TITLE_FILE = path.join(SHOBDO_MDX_DIR, "title.html");
export const SHOBDO_DESC_FILE = path.join(SHOBDO_MDX_DIR, "description.html");

export const VENV_MDICT = path.join(
	os.homedir(),
	".venvs",
	"mdict-utils",
	"bin",
	"mdict",
);

export const green = Stylog.ansi16("greenBright");
export const red = Stylog.ansi16("redBright");

export const sampleUrls = {
	en_bn: "https://accessibledictionary.gov.bd/inc/inc_en_bn.php",
	bn_bn: "https://accessibledictionary.gov.bd/inc/inc_bn_bn.php",
	bn_en: "https://accessibledictionary.gov.bd/inc/bn-to-en-home.php",
};

export const banglaAlphabet = [
	"অ",
	"আ",
	"ই",
	"ঈ",
	"উ",
	"ঊ",
	"ঋ",
	"এ",
	"ঐ",
	"ও",
	"ঔ",
	"ক",
	"খ",
	"গ",
	"ঘ",
	"ঙ",
	"চ",
	"ছ",
	"জ",
	"ঝ",
	"ঞ",
	"ট",
	"ঠ",
	"ড",
	"ঢ",
	"ণ",
	"ত",
	"থ",
	"দ",
	"ধ",
	"ন",
	"প",
	"ফ",
	"ব",
	"ভ",
	"ম",
	"য",
	"র",
	"ল",
	"শ",
	"ষ",
	"স",
	"হ",
];

export const englishAlphabet = [
	"A",
	"B",
	"C",
	"D",
	"E",
	"F",
	"G",
	"H",
	"I",
	"J",
	"K",
	"L",
	"M",
	"N",
	"O",
	"P",
	"Q",
	"R",
	"S",
	"T",
	"U",
	"V",
	"W",
	"X",
	"Y",
	"Z",
];

export const bnLibAlphabet = [
	"অ",
	"আ",
	"ই",
	"ঈ",
	"উ",
	"ঊ",
	"ঋ",
	"এ",
	"ঐ",
	"ও",
	"ঔ",
	"ক",
	"ক্ষ",
	"খ",
	"গ",
	"ঘ",
	"ঙ",
	"চ",
	"ছ",
	"জ",
	"ঝ",
	"ঞ",
	"ট",
	"ঠ",
	"ড",
	"ঢ",
	"ণ",
	"ত",
	"থ",
	"দ",
	"ধ",
	"ন",
	"প",
	"ফ",
	"ব",
	"ভ",
	"ম",
	"য",
	"র",
	"ল",
	"শ",
	"ষ",
	"স",
	"হ",
];
