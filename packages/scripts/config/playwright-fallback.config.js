const path = require( 'path' );
const baseConfig = require( './playwright.config.js' );

// Playwright resolves a relative `testDir` against the directory of the config
// file passed with `--config`. For this fallback that is inside `node_modules`,
// so resolve the project's `specs` folder from the working directory instead.
module.exports = {
	...baseConfig,
	testDir: path.resolve( 'specs' ),
};
