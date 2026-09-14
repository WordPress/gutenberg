/**
 * Root-owned repairs to third-party manifests, applied by npm before it
 * resolves the tree. Drop a repair once the linked upstream fix ships.
 *
 * Every repair is conditional: it asserts the manifest still needs it and
 * calls `obsolete()` when it does not, so an upstream fix fails the install
 * naming the entry to delete instead of being overwritten unnoticed. The
 * assertions order ranges rather than match them as strings, so upstream
 * moving past a repair fails too instead of being rolled back unnoticed.
 * Keep that contract when adding one, and never repair a field blindly.
 *
 * @see https://docs.npmjs.com/cli/configuring-npm/npm-extension
 */

/**
 * Peer ranges that upstream has not widened yet, keyed by package name.
 * `major` limits each repair to the release line that needs it.
 */
const PEER_RANGES = {
	// https://github.com/import-js/eslint-plugin-import/issues/3227
	'eslint-plugin-import': {
		major: 2,
		peerDependencies: {
			eslint: '^2 || ^3 || ^4 || ^5 || ^6 || ^7.2.0 || ^8 || ^9 || ^10',
		},
	},
	// https://github.com/jsx-eslint/eslint-plugin-jsx-a11y/issues/1075
	'eslint-plugin-jsx-a11y': {
		major: 6,
		peerDependencies: {
			eslint: '^3 || ^4 || ^5 || ^6 || ^7 || ^8 || ^9 || ^10',
		},
	},
	// https://github.com/jsx-eslint/eslint-plugin-react/issues/3977
	'eslint-plugin-react': {
		major: 7,
		peerDependencies: {
			eslint: '^3 || ^4 || ^5 || ^6 || ^7 || ^8 || ^9.7 || ^10',
		},
	},
};

/**
 * Dependency ranges a dependent pins below a release it needs, keyed by the
 * dependent. `major` limits each repair to the release line that needs it.
 */
const DEPENDENCY_RANGES = {
	/*
	 * Yjs 14 ships as @y/y, and @y/protocols encodes with it. Resolving the
	 * declared `yjs` range instead gives the server a second implementation,
	 * whose documents lack store.getClock.
	 */
	'@y/websocket-server': {
		major: 0,
		dependencies: {
			yjs: 'npm:@y/y@^14.0.0-rc.7',
		},
	},
};

/**
 * Packages whose declarations import React types they never declare. Under
 * `install-strategy=linked` those types resolve to `any` for every consumer.
 */
const UNDECLARED_TYPES = {
	'@ariakit/react-components': [ '@types/react' ],
	'@ariakit/react-utils': [ '@types/react' ],
	'@dnd-kit/core': [ '@types/react' ],
	'@dnd-kit/sortable': [ '@types/react' ],
	'@dnd-kit/utilities': [ '@types/react' ],
	'@floating-ui/react-dom': [ '@types/react' ],
	'@react-spring/core': [ '@types/react' ],
	'@react-spring/shared': [ '@types/react' ],
	'@react-spring/types': [ '@types/react' ],
	'@react-spring/web': [ '@types/react' ],
	'@tanstack/react-router': [ '@types/react' ],
	cmdk: [ '@types/react' ],
	'framer-motion': [ '@types/react' ],
	're-resizable': [ '@types/react' ],
	'react-colorful': [ '@types/react' ],
	'react-easy-crop': [ '@types/react' ],
};

/**
 * Reads the versions and ranges the repairs compare. A range is an exact
 * version or a single `^`, `~` or `>=` range, optionally joined by `||`.
 * Anything else reads as null and is left to the equality the assertions
 * fall back on. Ranges compare by numeric collation, which reads `9.10` above
 * `9.9` but ranks a shorter version below the same one written out in full.
 */
class Version {
	/**
	 * @param {string} version Version to read the release line from.
	 * @return {number} The major version.
	 */
	static major( version ) {
		return Number( version.split( '.' )[ 0 ] );
	}

	/**
	 * @param {string} spec Spec to split.
	 * @return {{alias: ?string, range: string}} The package an alias points at, if any, and the range.
	 */
	static split( spec ) {
		const alias = /^npm:((?:@[^@/]+\/)?[^@/]+)@(.+)$/.exec( spec );
		return alias
			? { alias: alias[ 1 ], range: alias[ 2 ] }
			: { alias: null, range: spec };
	}

	/**
	 * @param {string} term Single range term to read.
	 * @return {?{release: string, pre: string}} Lowest version the term admits, or null.
	 */
	static floor( term ) {
		const parsed = /^(?:\^|~|>=|=)?\s*(\d+(?:\.\d+)*)(?:-([\w.-]+))?$/.exec(
			term.trim()
		);
		return parsed ? { release: parsed[ 1 ], pre: parsed[ 2 ] ?? '' } : null;
	}

	/**
	 * @param {Object} a First floor.
	 * @param {Object} b Second floor.
	 * @return {number} Negative when a is lower, positive when a is higher, zero when they match.
	 */
	static compare( a, b ) {
		const numeric = ( left, right ) =>
			left.localeCompare( right, 'en', { numeric: true } );
		const byRelease = numeric( a.release, b.release );
		if ( byRelease !== 0 ) {
			return byRelease;
		}
		// A prerelease ranks below the release it leads to.
		if ( ! a.pre || ! b.pre ) {
			return ( b.pre ? 1 : 0 ) - ( a.pre ? 1 : 0 );
		}
		return numeric( a.pre, b.pre );
	}

	/**
	 * @param {string} range Range to read, which may be a `||` union.
	 * @param {Object} floor Floor to compare its terms against.
	 * @return {boolean} Whether a term starts at or above the floor.
	 */
	static reaches( range, floor ) {
		return range.split( '||' ).some( ( term ) => {
			const start = Version.floor( term );
			return !! start && Version.compare( start, floor ) >= 0;
		} );
	}
}

/**
 * Fails the install when a manifest no longer needs its repair, naming the
 * entry to delete. A silent skip would instead hide the upstream fix.
 *
 * @param {Object} pkg    The manifest npm is about to read.
 * @param {string} reason What upstream changed, as a clause.
 */
function obsolete( pkg, reason ) {
	throw new Error(
		`${ pkg.name }@${ pkg.version } ${ reason }, so its .npm-extension.mjs repair is obsolete: remove the entry.`
	);
}

export function transformManifest( pkg, context ) {
	const peerRanges = PEER_RANGES[ pkg.name ];
	if ( peerRanges && Version.major( pkg.version ) === peerRanges.major ) {
		for ( const [ name, range ] of Object.entries(
			peerRanges.peerDependencies
		) ) {
			if ( ! pkg.peerDependencies?.[ name ] ) {
				obsolete( pkg, `no longer declares ${ name } as a peer` );
			}
			// A widening only appends the newest major, so reaching it leaves nothing to repair.
			const declared = pkg.peerDependencies[ name ];
			const newest = range.split( '||' ).pop().trim();
			if ( Version.reaches( declared, Version.floor( newest ) ) ) {
				obsolete(
					pkg,
					`declares ${ name } as ${ declared }, which already reaches ${ newest }`
				);
			}
		}
		pkg.peerDependencies = {
			...pkg.peerDependencies,
			...peerRanges.peerDependencies,
		};
		context.log( `widened peer ranges of ${ pkg.name }@${ pkg.version }` );
	}

	const dependencyRanges = DEPENDENCY_RANGES[ pkg.name ];
	if (
		dependencyRanges &&
		Version.major( pkg.version ) === dependencyRanges.major
	) {
		for ( const [ name, range ] of Object.entries(
			dependencyRanges.dependencies
		) ) {
			if ( ! pkg.dependencies?.[ name ] ) {
				obsolete( pkg, `no longer depends on ${ name }` );
			}
			const declared = pkg.dependencies[ name ];
			const repair = Version.split( range );
			const current = Version.split( declared );
			const floor = Version.floor( repair.range );
			/*
			 * Across an alias the two ranges describe different packages, so
			 * only an identical spec says the repair is spent.
			 */
			const spent =
				current.alias === repair.alias
					? Version.reaches( current.range, floor )
					: declared === range;
			if ( spent ) {
				obsolete(
					pkg,
					`asks for ${ name }@${ declared }, at or above the ${ range } this repair raises it to`
				);
			}
			pkg.dependencies[ name ] = range;
			context.log(
				`raised ${ name } to ${ range } for ${ pkg.name }@${ pkg.version }`
			);
		}
	}

	for ( const name of UNDECLARED_TYPES[ pkg.name ] ?? [] ) {
		if ( pkg.dependencies?.[ name ] || pkg.peerDependencies?.[ name ] ) {
			obsolete( pkg, `declares ${ name } itself now` );
		}
		pkg.peerDependencies = { ...pkg.peerDependencies, [ name ]: '*' };
		pkg.peerDependenciesMeta = {
			...pkg.peerDependenciesMeta,
			[ name ]: { optional: true },
		};
		context.log( `added optional peer ${ name } to ${ pkg.name }` );
	}

	return pkg;
}
