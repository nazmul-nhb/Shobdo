// @ts-check

import { defineScriptConfig, expressMongooseZodTemplate } from "nhb-scripts";

export default defineScriptConfig({
	format: {
		args: ["--write"],
		files: ["."],
		ignorePath: ".prettierignore",
	},
	commit: {
		runFormatter: false, // do not run formatter,  use `true` to format before committing
	},
	count: {
		defaultPath: ".",
		excludePaths: ["node_modules", "dist", "build"],
	},
});
