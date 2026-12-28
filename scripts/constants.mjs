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
export const OUT_TXT = path.join(MDX_DIR, "shobdo.txt");
export const OUT_MDX = path.join(MDX_DIR, "Shobdo Bangla Dictionary.mdx");
export const TITLE_FILE = path.join(MDX_DIR, "title.html");
export const DESC_FILE = path.join(MDX_DIR, "description.html");
export const VENV_MDICT = path.join(
	os.homedir(),
	".venvs",
	"mdict-utils",
	"bin",
	"mdict",
);

export const green = Stylog.ansi16("greenBright");
export const red = Stylog.ansi16("redBright");
