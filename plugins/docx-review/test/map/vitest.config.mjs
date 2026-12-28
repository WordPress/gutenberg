/*
 * Runs the tests that need the editor's packages, from the repository root:
 *
 *   npm exec --no --workspace @wordpress/unit-tests -- vitest run --config ../../plugins/docx-review/test/map/vitest.config.mjs
 */
import { createRequire } from 'node:module';
import config from '../../../../test/unit/vitest.config.mjs';

const jsdom = config.test.projects.find(
	( project ) => project.test.name === 'jsdom'
);

const nodeRequire = createRequire(
	new URL( '../../../../test/unit/vitest.config.mjs', import.meta.url )
);

export default {
	...config,
	resolve: {
		...config.resolve,
		alias: [
			...config.resolve.alias,
			// The test libraries belong to the unit test workspace.
			{
				find: '@testing-library/react',
				replacement: nodeRequire.resolve( '@testing-library/react' ),
			},
		],
	},
	test: {
		...config.test,
		projects: [
			{
				...jsdom,
				extends: true,
				test: {
					...jsdom.test,
					include: [ 'plugins/docx-review/test/map/*.jsdom.test.js' ],
				},
			},
		],
	},
};
