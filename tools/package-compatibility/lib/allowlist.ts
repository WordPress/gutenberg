import { readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isWordPressPackageName } from './analysis/module-resolution.ts';

export type AllowlistedPath = {
	package: string;
	relativePath: string;
	reason: string;
};
export type Allowlist = ReadonlyMap< string, ReadonlyMap< string, string > >;
export type SkippedPath = AllowlistedPath & { file: string };

export function readAllowlist(
	filename = fileURLToPath( new URL( '../allowlist.json', import.meta.url ) )
): Allowlist {
	let entries: unknown;
	try {
		entries = JSON.parse( readFileSync( filename, 'utf8' ) );
	} catch ( error ) {
		const message =
			error instanceof Error ? error.message : String( error );
		throw new Error(
			`Could not read the allowlist at ${ filename }. ${ message }`
		);
	}
	if ( ! Array.isArray( entries ) ) {
		throw new Error(
			`The allowlist at ${ filename } must be a JSON array.`
		);
	}
	const allowlist = new Map< string, Map< string, string > >();
	for ( const [ index, entry ] of entries.entries() ) {
		if ( ! isAllowlistedPath( entry ) ) {
			throw new Error(
				`Allowlist entry ${ index + 1 } in ${ filename } must have a WordPress package name, a relativePath in src/, and a non-empty reason.`
			);
		}
		const paths =
			allowlist.get( entry.package ) ?? new Map< string, string >();
		if ( paths.has( entry.relativePath ) ) {
			throw new Error(
				`The allowlist at ${ filename } lists ${ entry.package }/${ entry.relativePath } more than once.`
			);
		}
		paths.set( entry.relativePath, entry.reason.trim() );
		allowlist.set( entry.package, paths );
	}
	return allowlist;
}

function isAllowlistedPath( entry: unknown ): entry is AllowlistedPath {
	if (
		! entry ||
		typeof entry !== 'object' ||
		! ( 'package' in entry ) ||
		typeof entry.package !== 'string' ||
		! isWordPressPackageName( entry.package ) ||
		! ( 'relativePath' in entry ) ||
		typeof entry.relativePath !== 'string' ||
		! ( 'reason' in entry ) ||
		typeof entry.reason !== 'string' ||
		! entry.reason.trim()
	) {
		return false;
	}
	const file = entry.relativePath;
	return (
		file.startsWith( 'src/' ) &&
		/\.[cm]?[jt]sx?$/.test( file ) &&
		! file.includes( '\\' ) &&
		file
			.split( '/' )
			.every( ( part ) => part && part !== '.' && part !== '..' )
	);
}

export function readSourcePath(
	root: string,
	file: string
): string | undefined {
	let map: unknown;
	try {
		map = JSON.parse( readFileSync( `${ file }.map`, 'utf8' ) );
	} catch {
		// A missing or unreadable source map leaves the built file in the scan.
		return;
	}
	if (
		! map ||
		typeof map !== 'object' ||
		! ( 'version' in map ) ||
		map.version !== 3 ||
		! ( 'sources' in map ) ||
		! Array.isArray( map.sources ) ||
		map.sources.length !== 1 ||
		typeof map.sources[ 0 ] !== 'string'
	) {
		return;
	}
	const sourceRoot = 'sourceRoot' in map ? map.sourceRoot : undefined;
	if ( sourceRoot !== undefined && typeof sourceRoot !== 'string' ) {
		return;
	}
	const source = resolve(
		dirname( file ),
		sourceRoot ?? '',
		map.sources[ 0 ]
	);
	const path = relative( root, source ).split( sep ).join( '/' );
	return path.startsWith( 'src/' ) ? path : undefined;
}
