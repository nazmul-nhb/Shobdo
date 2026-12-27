import type { Nullable } from "toolbox-x/types";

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
}
