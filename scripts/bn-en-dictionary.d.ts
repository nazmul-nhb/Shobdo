declare module "bn-en-dictionary" {
	export interface DictionaryEntry {
		en: string;
		bn: string;
		pos: string;
		def: string;
		source: string;
		license: string;
		romanised: string;
		[key: string]: unknown;
	}

	export interface Dictionary {
		readonly dictionary: DictionaryEntry[];
		translate(input: string): DictionaryEntry[];
	}

	const dictionary: Dictionary;

	export = dictionary;
}
