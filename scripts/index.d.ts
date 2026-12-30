import type { Nullable } from "toolbox-x/types";
import type { TupleOf } from "toolbox-x/types/utils";

declare global {
	interface Word {
		word: string;
		pronunciation: string;
		etymology: Nullable<Etymology>;
		part_of_speech: Nullable<string>;
		meanings: string[];
		english_translation: Nullable<string>;
		examples: string[];
	}

	interface Etymology {
		source_language: Nullable<string>;
		derivation: string;
	}

	interface Word2 {
		pron: TupleOf<Nullable<string>, 2>;
		bn: string;
		en: string;
		bn_syns: string[];
		en_syns: string[];
		sents: string[];
	}

	interface WikiDictionaryEntry {
		en: string;
		bn: string;
		pos: string;
		def: string;
		source: string;
		license: string;
		romanised: string;
		[key: string]: unknown;
	}
}
