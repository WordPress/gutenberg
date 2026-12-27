import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
const require = createRequire( import.meta.url );
const { buildBlueprint } = require( '../runtime/playground/blueprint-builder' );

describe( 'buildBlueprint', () => {
	it( 'installs a ZIP plugin in the folder wp-env named it after', () => {
		const { steps } = buildBlueprint( {
			env: {
				development: {
					pluginSources: [
						{
							type: 'zip',
							url: 'https://example.com/from-url.zip',
							basename: 'my-plugin',
						},
					],
				},
			},
		} );
		expect(
			steps.find( ( { step } ) => step === 'installPlugin' ).options
				.targetFolderName
		).toBe( 'my-plugin' );
	} );
} );
