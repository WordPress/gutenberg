export {
	getPackageInfo,
	getPackageInfoFromFile,
} from '@wordpress/dependency-extraction-rolldown-plugin/package-utils';

/**
 * @typedef {import('@wordpress/dependency-extraction-rolldown-plugin/package-utils').PackageJson} PackageJson
 */

/**
 * @typedef {PackageJson & { route: { path: string; page?: string } }} RoutePackageJson
 */

/**
 * Interprets a configuration value as a boolean, where `"true"` and `"1"`
 * are considered true while all other values are false.
 *
 * @param {string|undefined} value The configuration value to interpret.
 * @return {boolean|undefined} Boolean interpretation of the given configuration value, or undefined if not set.
 */
export const boolConfigVal = ( value ) => {
	if ( value === undefined ) {
		return undefined;
	}
	return [ 'true', '1' ].includes( value.toLowerCase() );
};
