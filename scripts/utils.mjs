// @ts-check
/// <reference path="./index.d.ts" />

import fsp from "node:fs/promises";
import { isString } from "toolbox-x/guards";
import {
	banglaAlphabet,
	englishAlphabet,
	SOURCE_FILE,
	sampleUrls,
} from "./constants.mjs";

/**
 * @import { Uncertain } from "toolbox-x/types";
 */

/**
 * Checks whether a nullable string has non-whitespace content.
 * @param {Uncertain<string>} value
 * @returns {value is string}
 */
export function hasText(value) {
	return isString(value) && value.trim().length > 0;
}

/**
 * Ensures a directory exists.
 * @param {string} dirPath
 * @returns {Promise<void>}
 */
export async function ensureDir(dirPath) {
	await fsp.mkdir(dirPath, { recursive: true });
}

/**
 * Loads and parses the source dictionary JSON asynchronously.
 * @returns {Promise<Array<Word>>}
 */
export async function loadDictionary() {
	const raw = await fsp.readFile(SOURCE_FILE, "utf8");
	return JSON.parse(raw);
}

/**
 * Escapes HTML special characters and collapses internal newlines.
 * @param {Uncertain<string>} value
 * @returns {string}
 */
export function escapeHtml(value) {
	if (!value) return "";
	return String(value)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;")
		.replace(/\r?\n+/g, " ");
}

/**
 * Escapes XML special characters.
 * @param {Uncertain<string>} value
 * @returns {string}
 */
export function escapeXml(value) {
	if (!value) return "";
	return String(value).replace(/[<>&'"]/g, (c) => {
		switch (c) {
			case "<":
				return "&lt;";
			case ">":
				return "&gt;";
			case "&":
				return "&amp;";
			case "'":
				return "&apos;";
			case '"':
				return "&quot;";
			default:
				return c;
		}
	});
}

/**
 * Escapes a field for RFC 4180 CSV output.
 * @param {Uncertain<string>} value
 * @returns {string}
 */
export function escapeCsv(value) {
	if (!value) return "";
	const stringified = String(value).replace(/"/g, '""');
	if (/[",\r\n]/.test(stringified)) {
		return `"${stringified}"`;
	}
	return stringified;
}

/**
 * Formats a nullable string as a SQLite literal or NULL.
 * @param {Uncertain<string>} value
 * @returns {string}
 */
export function toSqlValue(value) {
	if (!hasText(value)) return "NULL";
	return `'${String(value).replace(/'/g, "''")}'`;
}

/**
 *
 * @param {keyof (typeof sampleUrls)} type
 * @returns {Array<string>}
 */
export function buildUrls(type) {
	const baseUrl = sampleUrls[type];

	const alphabets = type.startsWith("bn") ? banglaAlphabet : englishAlphabet;

	return alphabets.map((letter) => baseUrl.concat(`?alp=${letter}&page=1`));
}
