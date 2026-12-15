import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
const require = createRequire( import.meta.url );
const { buildBlueprint } = require( '../blueprint-builder' );
const { DEFAULT_ADMIN_EMAIL } = require( '../../../config/parse-config' );

/**
 * Builds the smallest config object `buildBlueprint` needs.
 *
 * @param {Object} environmentConfig Environment options to override.
 * @return {Object} A wp-env config object.
 */
function buildConfig( environmentConfig = {} ) {
	return {
		env: {
			development: {
				phpVersion: null,
				multisite: false,
				siteTitle: null,
				adminEmail: DEFAULT_ADMIN_EMAIL,
				pluginSources: [],
				themeSources: [],
				config: {},
				...environmentConfig,
			},
		},
	};
}

/**
 * Finds the step that sets site options, if the blueprint has one.
 *
 * @param {Object} blueprint The blueprint to search.
 * @return {Object|undefined} The step.
 */
function getSiteOptionsStep( blueprint ) {
	return blueprint.steps.find( ( step ) => step.step === 'setSiteOptions' );
}

describe( 'buildBlueprint', () => {
	it( 'sets the site title and admin email that were configured', () => {
		const blueprint = buildBlueprint(
			buildConfig( {
				siteTitle: 'Development',
				adminEmail: 'admin@wpenv.com',
			} )
		);

		expect( getSiteOptionsStep( blueprint ) ).toEqual( {
			step: 'setSiteOptions',
			options: {
				blogname: 'Development',
				admin_email: 'admin@wpenv.com',
			},
		} );
	} );

	it( 'sets only the site title when only it was configured', () => {
		const blueprint = buildBlueprint(
			buildConfig( { siteTitle: 'Development' } )
		);

		expect( getSiteOptionsStep( blueprint ) ).toEqual( {
			step: 'setSiteOptions',
			options: { blogname: 'Development' },
		} );
	} );

	it( 'leaves the site options alone when neither was configured', () => {
		const blueprint = buildBlueprint( buildConfig() );

		expect( getSiteOptionsStep( blueprint ) ).toBeUndefined();
	} );
} );
