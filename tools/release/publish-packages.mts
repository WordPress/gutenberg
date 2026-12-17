import { closeSync, mkdtempSync, openSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
	backport,
	clearRemoteRelease,
	gitIn,
	publicState,
	publishGit,
	readLocalRelease,
	readRemoteRelease,
	remoteRefs,
	routes,
	saveRemoteRelease,
	scratchNamespace,
} from './lib/release-publication-git.mts';
import type { Config, Git, Release } from './lib/release-publication-git.mts';
import {
	matchArchives,
	npm,
	orderUploads,
	packageSpec,
	releaseRegistry,
	verifyArchive,
} from './lib/release-publication-registry.mts';
import { packPackages } from './pack-packages.mts';
const require = createRequire( import.meta.url );
const onExit: (
	callback: () => void,
	options: { alwaysLast: boolean }
) => () => void = require( 'signal-exit' );

const cancelWarning =
	'npm may still report a recent upload as missing. --cancel deletes the saved release needed for automatic recovery.';

function assertClean( git: Git ) {
	if (
		git( [ 'status', '--porcelain=v1', '--untracked-files=all' ] ).output
	) {
		throw new Error( 'Package publication requires a clean checkout.' );
	}
}

async function runPostUploadScripts( cwd: string ) {
	for ( const event of [ 'publish', 'postpublish' ] ) {
		await npm( [ 'run', '--ignore-scripts', '--if-present', event ], {
			cwd,
		} );
	}
}

async function cancelRelease(
	checkout: string,
	config: Config,
	release: Release
) {
	const registry = releaseRegistry(
		checkout,
		release.commit,
		config.distTag
	);
	const expected = new Set( release.packages.map( packageSpec ) );
	const candidates = release.legacy ? release.allPackages : release.packages;
	for ( const pkg of candidates ) {
		const data = await registry.lookup( pkg );
		const spec = packageSpec( pkg );
		if (
			data &&
			( expected.has( spec ) ||
				! /^[0-9a-f]{40}$/.test( data.gitHead ?? '' ) ||
				data.gitHead === release.commit )
		) {
			throw new Error(
				`Cannot cancel. npm has ${ spec } with gitHead ${ data.gitHead ?? '(missing)' }.`
			);
		}
		process.stderr.write(
			`npm ${ spec } ${ data ? `has unrelated gitHead ${ data.gitHead }` : 'is missing' }.\n`
		);
	}
}

export async function publishPackages(
	checkout: string,
	config: Config,
	record?: string,
	cancel = false
) {
	const git = gitIn( checkout );
	const lock = git( [
		'rev-parse',
		'--path-format=absolute',
		'--git-path',
		'publish-packages.lock',
	] ).output;
	closeSync( openSync( lock, 'wx' ) );
	let outputDirectory: string | undefined;
	const cleanup = () => {
		if ( outputDirectory ) {
			rmSync( outputDirectory, { recursive: true, force: true } );
		}
		rmSync( lock, { force: true } );
	};
	const unsubscribe = onExit( cleanup, { alwaysLast: true } );
	let result;
	try {
		outputDirectory = mkdtempSync( join( tmpdir(), 'publish-packages-' ) );
		result = await runPublication(
			git,
			checkout,
			config,
			outputDirectory,
			record,
			cancel
		);
	} finally {
		unsubscribe();
		cleanup();
	}
	return result;
}

async function runPublication(
	git: Git,
	checkout: string,
	config: Config,
	outputDirectory: string,
	record: string | undefined,
	cancel: boolean
) {
	const namespace = scratchNamespace( config );
	let active: Release | null = null;
	try {
		assertClean( git );
		let saved = remoteRefs( git, [ `${ namespace }/*` ] );
		if ( saved.size ) {
			active = readRemoteRelease( git, config, saved );
			if ( record ) {
				const local = readLocalRelease(
					git,
					checkout,
					config,
					record,
					active.tags
				);
				if (
					local?.commit !== active.commit ||
					local.pluginBranch !== active.pluginBranch ||
					local.install !== active.install ||
					local.changelog !== active.changelog
				) {
					throw new Error(
						`Prepared record ${ record } disagrees with the release saved in ${ namespace }.`
					);
				}
			}
		} else if ( record ) {
			active = readLocalRelease( git, checkout, config, record );
		} else {
			throw new Error(
				`No prepared release at origin ${ namespace }. Pass a verified local preparation record or reconcile the release manually.`
			);
		}
		if ( ! active ) {
			return { status: 'empty' };
		}
		const release = active;
		const initialState = publicState( git, config, release );
		git( [ 'checkout', '--quiet', '--detach', release.commit ] );
		assertClean( git );
		const savedReleaseStillMatches = () => {
			const remote = remoteRefs( git, [ `${ namespace }/*` ] );
			if (
				remote.size !== saved.size ||
				[ ...saved ].some(
					( [ ref, oid ] ) => remote.get( ref ) !== oid
				)
			) {
				throw new Error( `Prepared refs changed in ${ namespace }.` );
			}
		};
		if ( cancel ) {
			const assertUnpublished = (
				state: ReturnType< typeof publicState >
			) => {
				if (
					state.contains ||
					state.missing.size !== release.tags.size
				) {
					throw new Error(
						'Cannot cancel. Public Git metadata for the prepared release already exists.'
					);
				}
			};
			assertUnpublished( initialState );
			await cancelRelease( checkout, config, release );
			assertUnpublished( publicState( git, config, release ) );
			savedReleaseStillMatches();
			if ( saved.size ) {
				process.stderr.write( cancelWarning + '\n' );
			}
			clearRemoteRelease( git, saved );
			return { status: 'cancelled', commit: release.commit };
		}
		if ( ! initialState.contains || initialState.missing.size ) {
			const registry = releaseRegistry(
				checkout,
				release.commit,
				config.distTag
			);
			const pending = await registry.missing( release.packages );
			process.stderr.write(
				`npm confirmed ${ release.packages.length - pending.length } prepared versions. ${ pending.length } are missing.\n`
			);
			if ( pending.length ) {
				const { stdout } = await npm( [ 'config', 'get', 'dry-run' ], {
					cwd: checkout,
				} );
				if ( stdout.trim() !== 'false' ) {
					throw new Error(
						'Disable npm dry-run before publishing archives.'
					);
				}
			}
			if ( ! saved.size ) {
				saved = saveRemoteRelease( git, config, release );
			}
			if ( pending.length ) {
				const flags =
					release.install === 'legacy-peer-deps'
						? [ '--legacy-peer-deps' ]
						: [];
				process.stderr.write(
					`Installing dependencies and packing ${ pending.length } package versions from ${ release.commit }.\n`
				);
				await npm( [ 'ci', ...flags ], { cwd: checkout } );
				assertClean( git );
				const archives = matchArchives(
					pending,
					await packPackages(
						checkout,
						release.commit,
						pending,
						outputDirectory
					)
				);
				for ( const archive of archives.values() ) {
					await verifyArchive( archive );
				}
				savedReleaseStillMatches();
				publicState( git, config, release );
				const stillMissing = await registry.missing( pending );
				for ( const pkg of orderUploads( stillMissing, archives ) ) {
					process.stderr.write(
						`Publishing ${ packageSpec( pkg ) }.\n`
					);
					await registry.upload(
						pkg,
						archives.get( packageSpec( pkg ) )!
					);
					await runPostUploadScripts(
						join( checkout, pkg.directory )
					);
				}
				if ( stillMissing.length ) {
					await runPostUploadScripts( checkout );
				}
			}
			await registry.verify( release.packages );
			savedReleaseStillMatches();
			publishGit( git, config, release );
		}
		assertClean( git );
		backport( git, config, release );
		savedReleaseStillMatches();
		clearRemoteRelease( git, saved );
		return { status: 'published', commit: release.commit };
	} catch ( error ) {
		process.stderr.write(
			`Inspect the prepared refs with git ls-remote --refs origin '${ namespace }/*'.\n`
		);
		if ( active ) {
			process.stderr.write(
				`Prepared commit ${ active.commit } for ${ config.branch }, npm dist-tag ${ config.distTag }.\n`
			);
		}
		throw error;
	}
}

async function main() {
	const usage =
		'Usage: node tools/release/publish-packages.mts <checkout> <next|latest|bugfix|wp> [--wp-version X.Y] [--record <file>] [--cancel]';
	const { positionals, values } = parseArgs( {
		allowPositionals: true,
		options: {
			help: { type: 'boolean' },
			record: { type: 'string' },
			'wp-version': { type: 'string' },
			cancel: { type: 'boolean' },
		},
	} );
	if ( values.help ) {
		process.stdout.write( `${ usage }\n\n${ cancelWarning }\n` );
		return;
	}
	const [ directory, type, ...rest ] = positionals;
	const route = routes.find( ( candidate ) => type === candidate );
	const version = values[ 'wp-version' ];
	if (
		! directory ||
		! route ||
		rest.length ||
		( route === 'wp'
			? ! /^\d+\.\d+$/.test( version ?? '' )
			: version !== undefined )
	) {
		throw new Error( usage );
	}
	const defaultTag = route === 'next' ? 'next' : 'latest';
	const branch = `wp/${ version ?? defaultTag }`;
	const distTag = version ? `wp-${ version }` : defaultTag;
	const checkout = gitIn( resolve( directory ) )( [
		'rev-parse',
		'--show-toplevel',
	] ).output;
	const result = await publishPackages(
		checkout,
		{ route, branch, distTag },
		values.record,
		values.cancel
	);
	process.stdout.write( JSON.stringify( result ) + '\n' );
}

if (
	process.argv[ 1 ] &&
	resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url )
) {
	main().catch( ( error ) => {
		process.exitCode = 1;
		console.error( error );
	} );
}
