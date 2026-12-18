import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { isAbsolute } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import type { PackedPackage } from '../pack-packages.mts';
const require = createRequire( import.meta.url );
const semver: {
	satisfies: ( version: string, range: string ) => boolean;
} = require( 'semver' );
export const npm: (
	args: string[],
	options: { cwd: string; stdio?: 'pipe' | 'inherit' }
) => Promise< { stdout: string } > = require( './run-npm.cts' );

type Version = { name: string; version: string };
export type Package = Version & { directory: string; registry?: string };
export type Archive = PackedPackage;
type Metadata = {
	name: string;
	version: string;
	gitHead?: string;
	'dist-tags'?: Record< string, string >;
};
const live = [ '--offline=false', '--prefer-online' ];

function retryDelay( attempt: number ) {
	return Math.min( 1_000 * 2 ** attempt, 120_000 );
}

export function packageSpec( { name, version }: Version ) {
	return `${ name }@${ version }`;
}

function isObject( value: unknown ): value is Record< string, unknown > {
	return (
		typeof value === 'object' && value !== null && ! Array.isArray( value )
	);
}

function npmNotFound( error: unknown ) {
	if (
		! isObject( error ) ||
		error.exitCode !== 1 ||
		typeof error.stdout !== 'string'
	) {
		return false;
	}
	try {
		const output = JSON.parse( error.stdout );
		return output?.error?.code === 'E404';
	} catch {
		return false;
	}
}

export function releaseRegistry(
	cwd: string,
	commit: string,
	distTag: string
) {
	const config = new Map< string, Promise< string > >();
	const login = new Map< string, Promise< unknown > >();
	const getConfig = ( key: string ) => {
		if ( ! config.has( key ) ) {
			config.set(
				key,
				npm( [ 'config', 'get', key ], { cwd } ).then( ( { stdout } ) =>
					stdout.trim()
				)
			);
		}
		return config.get( key )!;
	};
	async function registry( { name, registry: configured }: Package ) {
		const scope = /^(@[^/]+)\//.exec( name )?.[ 1 ];
		const scoped = scope
			? await getConfig( `${ scope }:registry` )
			: 'undefined';
		const value =
			scoped === 'undefined'
				? ( configured ?? ( await getConfig( 'registry' ) ) )
				: scoped;
		const url = new URL( value );
		if (
			! [ 'http:', 'https:' ].includes( url.protocol ) ||
			url.username ||
			url.password
		) {
			throw new Error( `Invalid npm registry for ${ name }.` );
		}
		return value;
	}
	async function lookup( pkg: Package ): Promise< Metadata | null > {
		const target = await registry( pkg );
		if ( ! login.has( target ) ) {
			login.set(
				target,
				npm( [ 'whoami', '--registry', target, ...live ], { cwd } )
			);
		}
		await login.get( target );
		const spec = packageSpec( pkg );
		let output;
		try {
			( { stdout: output } = await npm(
				[
					'view',
					spec,
					'name',
					'version',
					'gitHead',
					'dist-tags',
					'--json',
					'--registry',
					target,
					...live,
				],
				{ cwd }
			) );
		} catch ( error ) {
			if ( npmNotFound( error ) ) {
				return null;
			}
			throw error;
		}
		const parsed: unknown = JSON.parse( output );
		const entry: unknown =
			Array.isArray( parsed ) && parsed.length === 1
				? parsed[ 0 ]
				: parsed;
		if (
			! isObject( entry ) ||
			entry.name !== pkg.name ||
			entry.version !== pkg.version ||
			( entry.gitHead !== undefined &&
				typeof entry.gitHead !== 'string' ) ||
			( entry[ 'dist-tags' ] !== undefined &&
				! isObject( entry[ 'dist-tags' ] ) )
		) {
			throw new Error(
				`Unexpected npm registry metadata for ${ spec }.`
			);
		}
		return entry as Metadata;
	}
	async function missing( packages: Package[] ) {
		const pending = [];
		for ( const pkg of packages ) {
			const data = await lookup( pkg );
			if ( ! data ) {
				pending.push( pkg );
				continue;
			}
			const spec = packageSpec( pkg );
			if ( data.gitHead !== commit ) {
				throw new Error(
					`${ spec } has npm gitHead ${ data.gitHead ?? '(missing)' }, expected ${ commit }.`
				);
			}
			const tagged = data[ 'dist-tags' ]?.[ distTag ];
			if ( tagged !== pkg.version ) {
				throw new Error(
					`npm dist-tag ${ distTag } for ${ pkg.name } points to ${ tagged ?? '(missing)' }, expected ${ pkg.version }.`
				);
			}
		}
		return pending;
	}
	async function verify( packages: Package[] ) {
		let pending = await missing( packages );
		for ( let attempt = 0; pending.length && attempt < 17; attempt++ ) {
			await setTimeout( retryDelay( attempt ) );
			const retryingSubset = pending.length < packages.length;
			pending = await missing( pending );
			if ( retryingSubset && ! pending.length ) {
				pending = await missing( packages );
			}
		}
		if ( pending.length ) {
			throw new Error(
				`npm could not confirm ${ pending.map( packageSpec ).join( ', ' ) }.`
			);
		}
	}
	async function upload( pkg: Package, archive: Archive ) {
		const target = await registry( pkg );
		const args = [
			'publish',
			archive.path,
			'--tag',
			distTag,
			'--registry',
			target,
			'--ignore-scripts',
			'--workspaces=false',
			'--allow-file=all',
			...live,
			// A retried upload can repeat a request that npm accepted.
			'--fetch-retries=0',
		];
		await verifyArchive( archive );
		try {
			await npm( args, { cwd } );
		} catch ( error ) {
			process.stderr.write(
				`npm may have accepted ${ packageSpec( pkg ) }. Checking the registry. If publication stops, retry before cancelling. Cancellation removes the saved release needed for automatic recovery.\n`
			);
			let attempt = 0;
			while ( ( await missing( [ pkg ] ) ).length ) {
				// Stop after seven waits, about two minutes.
				if ( attempt === 7 ) {
					throw error;
				}
				await setTimeout( retryDelay( attempt++ ) );
			}
		}
	}
	return { lookup, missing, verify, upload };
}

export async function verifyArchive( archive: Archive ) {
	const integrity =
		'sha512-' +
		createHash( 'sha512' )
			.update( await readFile( archive.path ) )
			.digest( 'base64' );
	if ( integrity !== archive.integrity ) {
		throw new Error(
			`Archive digest changed for ${ packageSpec( archive ) } at ${ archive.path }.`
		);
	}
}

export function matchArchives( pending: Version[], archives: Archive[] ) {
	const expected = new Set( pending.map( packageSpec ) );
	const matched = new Map< string, Archive >();
	const paths = new Set< string >();
	for ( const archive of archives ) {
		const spec = packageSpec( archive );
		if (
			! expected.delete( spec ) ||
			! isAbsolute( archive.path ) ||
			! archive.path.endsWith( '.tgz' ) ||
			paths.has( archive.path ) ||
			! /^sha512-[A-Za-z0-9+/]{86}==$/.test( archive.integrity )
		) {
			throw new Error(
				`Unexpected validated archive for ${ spec } at ${ archive.path }.`
			);
		}
		matched.set( spec, archive );
		paths.add( archive.path );
	}
	if ( expected.size ) {
		throw new Error(
			`Missing validated archives for ${ [ ...expected ].join( ', ' ) }.`
		);
	}
	return matched;
}

export function orderUploads(
	pending: Package[],
	archives: ReadonlyMap< string, Archive >
) {
	const byName = new Map( pending.map( ( pkg ) => [ pkg.name, pkg ] ) );
	const remaining = new Map< Package, Package[] >();
	for ( const pkg of pending ) {
		const { manifest } = archives.get( packageSpec( pkg ) )!;
		const required = Object.entries( manifest.dependencies ?? {} ).filter(
			( [ name ] ) =>
				! Object.hasOwn( manifest.optionalDependencies ?? {}, name )
		);
		const peers = Object.entries( manifest.peerDependencies ?? {} ).filter(
			( [ name ] ) => ! manifest.peerDependenciesMeta?.[ name ]?.optional
		);
		const dependencies: Package[] = [];
		for ( const [ name, range ] of [ ...required, ...peers ] ) {
			const dependency = byName.get( name );
			if ( dependency && semver.satisfies( dependency.version, range ) ) {
				dependencies.push( dependency );
			}
		}
		remaining.set( pkg, dependencies );
	}

	const ordered: Package[] = [];
	while ( remaining.size ) {
		const next = pending.find( ( pkg ) =>
			remaining.get( pkg )?.every( ( dep ) => ! remaining.has( dep ) )
		);
		if ( ! next ) {
			throw new Error(
				`A dependency cycle blocks publication of ${ [ ...remaining.keys() ].map( packageSpec ).join( ', ' ) }.`
			);
		}
		remaining.delete( next );
		ordered.push( next );
	}
	return ordered;
}
