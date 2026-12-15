import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { readTarball } from './lib/tarball.mts';

const { values } = parseArgs( {
	options: {
		source: { type: 'string', default: '.' },
		'wp-7.2-source': { type: 'string' },
	},
} );
const source = resolve( values.source );
const released = resolve( values[ 'wp-7.2-source' ] ?? source );
const registry = 'https://registry.npmjs.org/';
const inputs = [
	[ '5.9', '2e5ee9957c2718c6e0318b859a4b54c04981d2ae' ],
	[ '6.1', 'b50ebcbabf8d28e6ed793f2d28f955f03073bce0' ],
	[ '6.4', 'd670451b89440c5df544668dff80f0c53c768699' ],
	[ '6.5', 'f1b456d5b1ccb28c398c031f0704d5d99461baea' ],
	[ '6.6', '3c116d9fff34fabea523c1f89c6c8c5db418c30a' ],
	[ '6.7', '71b23dd983241e0819c07922e7b20c0560b62703' ],
	[ '6.8', '1f5884b0e825199dc9a97d037b753acb3f871aec' ],
	[ '6.9', 'd0701eb1ed1aa36397cfd82952c739851d4f7e5d' ],
	[ '7.0', 'e3b7468f6b374de6a53d1c2145e4a1e7e1c07562' ],
	[ '7.1', '2b1b687359adfa57f63f90eb34cf9149edc255be' ],
	[ '7.2 before release', '616b106293ce00eda335743991c001e58e8f3db3' ],
	[ '7.2', '9398b25cb607f9c089d09612bd87bd594d3f0398' ],
];
const tarballCases = {
	'6.4': [ 'e2e-test-utils', 'env', 'scripts' ],
	'6.5': [ 'e2e-test-utils', 'e2e-tests', 'env', 'scripts' ],
	'6.6': [ 'e2e-tests', 'env', 'scripts' ],
	'6.7': [ 'e2e-tests', 'env' ],
	'6.8': [ 'e2e-tests', 'env' ],
	'6.9': [ 'e2e-tests', 'env' ],
};
const wp72PathExclusions = [
	'**/benchmark/*.js',
	'**/CHANGELOG.md',
	'**/__mocks__/**',
	'**/__tests__/**',
	'**/test/**',
	'**/storybook/**',
	'**/stories/**',
].map( ( pattern ) => `:(glob,exclude)${ pattern }` );

type Version = {
	gitHead?: string;
	dist: { tarball: string; integrity: string };
};
type Packument = {
	versions: Record< string, Version >;
	'dist-tags': Record< string, string >;
	time: Record< string, string >;
};

function git( repository: string, args: string[], missing = false ) {
	const result = spawnSync( 'git', args, {
		cwd: repository,
		env: {
			...process.env,
			GIT_ALLOW_PROTOCOL: 'file',
			GIT_NO_LAZY_FETCH: '1',
		},
		maxBuffer: 16 * 1024 * 1024,
	} );
	if ( result.status === 0 ) {
		return result.stdout;
	}
	if ( missing && result.status === 128 ) {
		return null;
	}
	throw result.error ?? new Error( result.stderr.toString() );
}

function listFiles( repository: string, commit: string, directory: string ) {
	return git( repository, [
		'ls-tree',
		'-r',
		'--name-only',
		'-z',
		commit,
		'--',
		directory,
	] )!
		.toString()
		.split( '\0' )
		.filter( Boolean );
}

function packagesAt( repository: string, commit: string ) {
	return listFiles( repository, commit, 'packages' )
		.filter( ( file ) => /^packages\/[^/]+\/package\.json$/.test( file ) )
		.map( ( file ) => ( {
			file,
			...JSON.parse(
				git( repository, [
					'show',
					`${ commit }:${ file }`,
				] )!.toString()
			),
		} ) )
		.filter( ( pkg ) => ! pkg.private );
}

async function readRegistry( url: string ) {
	if ( new URL( url ).origin !== new URL( registry ).origin ) {
		throw new Error( `Unexpected registry URL ${ url }.` );
	}
	const response = await fetch( url, {
		method: 'GET',
		redirect: 'error',
		signal: AbortSignal.timeout( 60_000 ),
	} );
	if ( ! response.ok ) {
		throw new Error( `GET ${ url } returned ${ response.status }.` );
	}
	return response;
}

function classifySource(
	repository: string,
	commit: string,
	file: string,
	version: string,
	gitHead?: string,
	exclusions: string[] = []
) {
	if ( ! gitHead || ! /^[0-9a-f]{40}$/.test( gitHead ) ) {
		return { status: 'missing gitHead' };
	}
	const manifest = git(
		repository,
		[ 'show', `${ gitHead }:${ file }` ],
		true
	);
	if ( ! manifest ) {
		return { status: 'source manifest unavailable' };
	}
	const sourceVersion = JSON.parse( manifest.toString() ).version;
	if ( sourceVersion !== version ) {
		return { status: 'source version differs', sourceVersion };
	}
	const directory = file.slice( 0, -'/package.json'.length );
	const paths = git( repository, [
		'diff',
		'--no-renames',
		'--name-only',
		'-z',
		gitHead,
		commit,
		'--',
		directory,
		...exclusions,
	] )!
		.toString()
		.split( '\0' )
		.filter( Boolean );
	return { status: paths.length ? 'tree differs' : 'tree matches', paths };
}

async function compareArchive(
	repository: string,
	commit: string,
	file: string,
	{ dist, gitHead }: Version
) {
	const directory = file.slice( 0, -'/package.json'.length );
	const archive = Buffer.from(
		await ( await readRegistry( dist.tarball ) ).arrayBuffer()
	);
	const integrity = `sha512-${ createHash( 'sha512' ).update( archive ).digest( 'base64' ) }`;
	if ( integrity !== dist.integrity ) {
		throw new Error( `Archive integrity differs for ${ dist.tarball }.` );
	}
	const files = readTarball( archive ).filter( ( { type } ) => type === '0' );
	const packed = JSON.parse(
		files
			.find( ( { path } ) => path === 'package/package.json' )!
			.content.toString()
	);
	const current = JSON.parse(
		git( repository, [ 'show', `${ commit }:${ file }` ] )!.toString()
	);
	if ( packed.name !== current.name || packed.version !== current.version ) {
		throw new Error( `Archive identity differs for ${ dist.tarball }.` );
	}
	const tracked = new Set( listFiles( repository, commit, directory ) );
	const differingFiles = [];
	let comparedFiles = 0;
	for ( const entry of files ) {
		const path = entry.path.slice( 'package/'.length );
		const { sha256 } = entry;
		const gitPath = `${ directory }/${ path }`;
		if (
			path === 'package.json' ||
			path === 'CHANGELOG.md' ||
			! tracked.has( gitPath )
		) {
			continue;
		}
		comparedFiles++;
		const currentFile = git( repository, [
			'show',
			`${ commit }:${ gitPath }`,
		] )!;
		const currentSha256 = createHash( 'sha256' )
			.update( currentFile )
			.digest( 'hex' );
		if ( currentSha256 !== sha256 ) {
			const baseline =
				gitHead && /^[0-9a-f]{40}$/.test( gitHead )
					? git(
							repository,
							[ 'show', `${ gitHead }:${ gitPath }` ],
							true
						)
					: null;
			differingFiles.push( {
				path,
				archiveSha256: sha256,
				currentSha256,
				archiveMatchesGitHead:
					baseline &&
					createHash( 'sha256' )
						.update( baseline )
						.digest( 'hex' ) === sha256,
			} );
		}
	}
	const themeMap = files.find(
		( { path } ) => path === 'package/build/activate-theme.js.map'
	);
	const themeActivation =
		themeMap && packed.name === '@wordpress/e2e-test-utils'
			? compareThemeActivation(
					repository,
					commit,
					directory,
					themeMap.content
				)
			: undefined;
	return {
		tarball: dist.tarball,
		integrity,
		comparedFiles,
		differingFiles,
		themeActivation,
		playwrightPeer:
			packed.name === '@wordpress/scripts'
				? {
						published:
							packed.peerDependencies[ '@playwright/test' ],
						branch: current.peerDependencies[ '@playwright/test' ],
					}
				: undefined,
	};
}

function compareThemeActivation(
	repository: string,
	commit: string,
	directory: string,
	map: Buffer
) {
	const { sources, sourcesContent } = JSON.parse( map.toString() );
	const path = 'src/activate-theme.js';
	const index = sources.indexOf( '@wordpress/e2e-test-utils/' + path );
	if ( index < 0 || typeof sourcesContent[ index ] !== 'string' ) {
		throw new Error(
			`Missing original source in the activation source map.`
		);
	}
	const published = createHash( 'sha256' )
		.update( sourcesContent[ index ] )
		.digest( 'hex' );
	const branch = createHash( 'sha256' )
		.update(
			git( repository, [
				'show',
				`${ commit }:${ directory }/${ path }`,
			] )!
		)
		.digest( 'hex' );
	return { path, published, branch };
}

const inventories = inputs.map( ( [ branch, commit ] ) => {
	const repository = branch === '7.2' ? released : source;
	return {
		branch,
		commit,
		repository,
		packages: packagesAt( repository, commit ),
	};
} );
const names = [
	...new Set(
		inventories.flatMap( ( { packages } ) =>
			packages.map( ( { name } ) => name )
		)
	),
].sort();
const packuments = new Map< string, Packument >();
for ( let start = 0; start < names.length; start += 8 ) {
	await Promise.all(
		names.slice( start, start + 8 ).map( async ( name ) => {
			const response = await readRegistry(
				registry + encodeURIComponent( name )
			);
			const document = ( await response.json() ) as Packument;
			// Keep exact versions referenced by the pinned Git trees.
			const versions = new Set(
				inventories.flatMap( ( { packages } ) =>
					packages
						.filter( ( pkg ) => pkg.name === name )
						.map( ( { version } ) => version )
				)
			);
			packuments.set( name, {
				'dist-tags': document[ 'dist-tags' ],
				time: Object.fromEntries(
					[ ...versions ].map( ( version ) => [
						version,
						document.time?.[ version ],
					] )
				),
				versions: Object.fromEntries(
					[ ...versions ]
						.filter( ( version ) => document.versions[ version ] )
						.map( ( version ) => [
							version,
							document.versions[ version ],
						] )
				),
			} );
		} )
	);
}
const branches = [];
for ( const { branch, commit, repository, packages } of inventories ) {
	const records = [];
	for ( const { file, name, version } of packages ) {
		const metadata = packuments.get( name )!;
		const existing = metadata.versions[ version ];
		const audit =
			branch === '7.2 before release' ||
			tarballCases[ branch ]?.includes(
				name.slice( '@wordpress/'.length )
			);
		records.push( {
			name,
			version,
			published: !! existing,
			publishedAt: metadata.time[ version ] ?? null,
			distTag:
				metadata[ 'dist-tags' ][ `wp-${ branch.split( ' ' )[ 0 ] }` ] ??
				null,
			gitHead: existing?.gitHead ?? null,
			source:
				audit && existing
					? classifySource(
							repository,
							commit,
							file,
							version,
							existing.gitHead,
							branch === '7.2 before release'
								? wp72PathExclusions
								: []
						)
					: undefined,
			archive:
				existing &&
				tarballCases[ branch ]?.includes(
					name.slice( '@wordpress/'.length )
				)
					? await compareArchive( repository, commit, file, existing )
					: undefined,
		} );
	}
	branches.push( { branch, commit, packages: records } );
	console.error(
		`wp/${ branch }: checked ${ records.length } exact versions.`
	);
}
console.log(
	JSON.stringify(
		{ observedAt: new Date().toISOString(), registry, branches },
		null,
		2
	)
);
