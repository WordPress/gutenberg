/**
 * The subset of Semantic Versioning 2.0.0 precedence the fixture needs.
 */

const VERSION =
	/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

/**
 * Parses a version.
 *
 * @param {string} version Version.
 *
 * @return {?{major: number, minor: number, patch: number, prerelease: string[]}} Parsed version, or null when invalid.
 */
export function parse( version ) {
	const match = VERSION.exec( version );
	if ( ! match ) {
		return null;
	}
	return {
		major: Number( match[ 1 ] ),
		minor: Number( match[ 2 ] ),
		patch: Number( match[ 3 ] ),
		prerelease: match[ 4 ] ? match[ 4 ].split( '.' ) : [],
	};
}

/**
 * Compares two versions by precedence.
 *
 * @param {string} a Version.
 * @param {string} b Version.
 *
 * @return {number} Negative, zero or positive.
 */
export function compare( a, b ) {
	const left = parse( a );
	const right = parse( b );
	if ( ! left || ! right ) {
		throw new Error( `Invalid version comparison: ${ a } and ${ b }` );
	}
	for ( const key of [ 'major', 'minor', 'patch' ] ) {
		if ( left[ key ] !== right[ key ] ) {
			return left[ key ] - right[ key ];
		}
	}
	// A version without prerelease identifiers has higher precedence.
	if ( ! left.prerelease.length || ! right.prerelease.length ) {
		return right.prerelease.length - left.prerelease.length;
	}
	const length = Math.max( left.prerelease.length, right.prerelease.length );
	for ( let index = 0; index < length; index++ ) {
		const l = left.prerelease[ index ];
		const r = right.prerelease[ index ];
		if ( l === undefined || r === undefined ) {
			return l === undefined ? -1 : 1;
		}
		if ( l === r ) {
			continue;
		}
		const lNumeric = /^\d+$/.test( l );
		const rNumeric = /^\d+$/.test( r );
		if ( lNumeric && rNumeric ) {
			return Number( l ) - Number( r );
		}
		if ( lNumeric !== rNumeric ) {
			return lNumeric ? -1 : 1;
		}
		return l < r ? -1 : 1;
	}
	return 0;
}

/**
 * Returns the highest version without prerelease identifiers.
 *
 * @param {string[]} versions Versions.
 *
 * @return {?string} Highest stable version, or null.
 */
export function maxStable( versions ) {
	return (
		versions
			.filter( ( version ) => parse( version )?.prerelease.length === 0 )
			.sort( compare )
			.at( -1 ) ?? null
	);
}

/**
 * Increments a version the way `semver.inc( version, 'patch' )` does.
 *
 * @param {string} version Version.
 *
 * @return {string} Next patch version.
 */
export function incPatch( version ) {
	const parsed = parse( version );
	if ( parsed.prerelease.length ) {
		return `${ parsed.major }.${ parsed.minor }.${ parsed.patch }`;
	}
	return `${ parsed.major }.${ parsed.minor }.${ parsed.patch + 1 }`;
}
