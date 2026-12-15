import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
	constants,
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { checkConsumer, CONSUMER_PACKAGES } from './lib/consumer.mts';
import { checkConsumerTypes } from './lib/consumer-types.mts';
import { isolatedEnv, writeSetupNodeUserconfig } from './lib/environment.mts';
import { run } from './lib/exec.mts';
import { startRegistry } from './lib/registry.mts';
import { readTarball } from './lib/tarball.mts';

const [ tools, savedRun, port, ...names ] = process.argv.slice( 2 );
assert(
	tools && savedRun && port,
	'Usage: node compare-packing.mts <packer checkout> <saved run> <loopback port> [scenario ...]'
);
const baseline = resolve( savedRun );
const packer = resolve( tools, 'tools/release/pack-packages.mts' );
const saved = JSON.parse(
	readFileSync( join( baseline, 'run.json' ), 'utf8' )
);
const root = mkdtempSync( join( tmpdir(), 'gutenberg-compare-packing-' ) );
const defaults = [
	'development',
	'stable',
	'bugfix',
	'wp-7.2',
	'wp-7.1',
	'already-tagged-head',
	'no-reachable-tag',
	'partial-publish-resume',
	'development-partial-publish-resume',
];
const token = 'gutenberg-rehearsal';
const userconfig = join( root, 'npmrc' );
const endpoint = `http://127.0.0.1:${ port }/`;
const toolchain = saved.toolchain;
const snapshotDir = resolve(
	process.env.REHEARSAL_SNAPSHOT ?? saved.snapshot.dir
);
const node = join( toolchain.node.binDir, 'node' );
const compiler = resolve(
	tools,
	'tools/build-scripts/node_modules/@typescript/native/bin/tsc'
);
const report = [];

function git( cwd, ...args ) {
	return execFileSync( 'git', args, {
		cwd,
		encoding: 'utf8',
		maxBuffer: 32 * 1024 * 1024,
		env: {
			...process.env,
			GIT_ALLOW_PROTOCOL: 'file',
			GIT_NO_LAZY_FETCH: '1',
		},
	} ).trimEnd();
}

function checkout( source, cwd, commit ) {
	mkdirSync( cwd );
	git( cwd, 'init', '--quiet', '--template=' );
	const original = join( source, '.git' );
	writeFileSync(
		join( cwd, '.git/objects/info/alternates' ),
		join( original, 'objects' ) + '\n'
	);
	if ( existsSync( join( original, 'shallow' ) ) ) {
		cpSync( join( original, 'shallow' ), join( cwd, '.git/shallow' ) );
	}
	git( cwd, 'checkout', '-q', '--detach', commit );
}

function inventory( archive ) {
	const entries = readTarball( archive ).filter(
		( entry ) => entry.type !== 'directory'
	);
	const manifest = entries.find(
		( entry ) => entry.path === 'package/package.json'
	);
	assert( manifest );
	return {
		manifest: JSON.parse( manifest.content.toString() ),
		files: new Map(
			entries
				.filter( ( entry ) => entry !== manifest )
				.map( ( entry ) => [ entry.path, entry ] )
		),
	};
}

function manifestDifferences( left, right, path = [] ) {
	if ( Object.is( left, right ) ) {
		return [];
	}
	if (
		left &&
		right &&
		typeof left === 'object' &&
		typeof right === 'object' &&
		Array.isArray( left ) === Array.isArray( right )
	) {
		return Array.from(
			new Set( [ ...Object.keys( left ), ...Object.keys( right ) ] )
		)
			.sort()
			.flatMap( ( key ) =>
				manifestDifferences( left[ key ], right[ key ], [
					...path,
					key,
				] )
			);
	}
	return [ { path, lerna: left, packed: right } ];
}

function vipsWorkerSourceMap( entry ) {
	const map = JSON.parse( entry.content.toString() );
	const pathImport =
		/^export \{ default \} from "\/[^"\n]+\/node_modules\/wasm-vips\/lib\/vips\.js";$/;
	const imports = map.sourcesContent.filter( ( source ) =>
		pathImport.test( source )
	);
	if ( imports.length !== 1 ) {
		return null;
	}
	map.sourcesContent = map.sourcesContent.map( ( source ) =>
		source === imports[ 0 ]
			? 'export { default } from "wasm-vips/lib/vips.js";'
			: source
	);
	return map;
}

function compare( reference, proposed ) {
	const left = inventory( reference );
	const right = inventory( proposed );
	const manifest = manifestDifferences( left.manifest, right.manifest );
	const bins = (
		typeof right.manifest.bin === 'string'
			? [ right.manifest.bin ]
			: Object.values( right.manifest.bin ?? {} )
	).map( ( value ) => posix.normalize( value ) );
	for ( const target of bins ) {
		const path = `package/${ target }`;
		const original = left.files.get( path );
		const packed = right.files.get( path );
		assert(
			original && packed,
			`Missing bin ${ right.manifest.name } ${ target }`
		);
		assert(
			/^[1357]/.test( original.mode.slice( -3 ) ),
			`Lerna bin is non-executable: ${ right.manifest.name } ${ target }`
		);
		assert(
			/^[1357]/.test( packed.mode.slice( -3 ) ),
			`Packed bin is non-executable: ${ right.manifest.name } ${ target }`
		);
	}
	const files = [];
	for ( const path of Array.from(
		new Set( [ ...left.files.keys(), ...right.files.keys() ] )
	).sort() ) {
		const a = left.files.get( path );
		const b = right.files.get( path );
		if (
			a?.sha256 !== b?.sha256 ||
			a?.mode !== b?.mode ||
			a?.type !== b?.type
		) {
			let vipsCheckoutPath = false;
			if (
				right.manifest.name === '@wordpress/vips' &&
				path === 'package/build-module/worker.mjs.map' &&
				a &&
				b &&
				a.mode === b.mode &&
				a.type === b.type
			) {
				const originalMap = vipsWorkerSourceMap( a );
				vipsCheckoutPath =
					originalMap !== null &&
					isDeepStrictEqual( originalMap, vipsWorkerSourceMap( b ) );
			}
			files.push( {
				path,
				vipsCheckoutPath,
				npmBinMode:
					a?.sha256 === b?.sha256 &&
					a?.type === b?.type &&
					a?.mode === '0644' &&
					b?.mode === '0755' &&
					bins.includes( path.split( '/' ).slice( 2 ).join( '/' ) ),
				lerna: a && {
					sha256: a.sha256,
					mode: a.mode,
					size: a.size,
					type: a.type,
				},
				packed: b && {
					sha256: b.sha256,
					mode: b.mode,
					size: b.size,
					type: b.type,
				},
			} );
		}
	}
	return {
		manifest,
		files,
		bins: bins.length,
		comparedFiles: left.files.size + 1,
	};
}

function stageRegistry( from, to, packages, uploads, pendingArchives ) {
	cpSync( from, to, { recursive: true, mode: constants.COPYFILE_FICLONE } );
	for ( const name of readdirSync( join( to, 'packuments' ) ) ) {
		const path = join( to, 'packuments', name );
		const packument = JSON.parse( readFileSync( path, 'utf8' ) );
		for ( const version of Object.values( packument.versions ) ) {
			if ( version.dist?.tarball ) {
				version.dist.tarball = new URL(
					new URL( version.dist.tarball ).pathname,
					endpoint
				).href;
			}
		}
		for ( const pkg of packages.filter(
			( item ) => item.name === packument.name
		) ) {
			const upload = uploads.get( `${ pkg.name }@${ pkg.version }` );
			const archive = pendingArchives.get(
				`${ pkg.name }@${ pkg.version }`
			);
			const bytes = readFileSync( archive.path );
			cpSync( archive.path, join( to, upload.tarball ) );
			const { manifest } = inventory( bytes );
			packument.versions[ pkg.version ] = {
				...manifest,
				dist: {
					...packument.versions[ pkg.version ].dist,
					shasum: createHash( 'sha1' )
						.update( bytes )
						.digest( 'hex' ),
					integrity: archive.integrity,
				},
			};
		}
		writeFileSync( path, JSON.stringify( packument ) );
	}
}

console.log( root );
writeSetupNodeUserconfig( userconfig, endpoint );
const env = isolatedEnv( {
	root,
	binDirs: [ toolchain.npm.binDir, toolchain.node.binDir ],
	userconfig,
	token,
	extra: { HUSKY: '0', NPM_CONFIG_FETCH_RETRIES: '0' },
} );
assert.equal(
	execFileSync( node, [ '--version' ], { env, encoding: 'utf8' } ).trim(),
	toolchain.node.version
);
assert.equal(
	execFileSync( 'npm', [ '--version' ], { env, encoding: 'utf8' } ).trim(),
	toolchain.npm.version
);

for ( const name of names.length ? names : defaults ) {
	const scenario = saved.scenarios.find( ( item ) => item.name === name );
	assert( scenario, `No saved scenario ${ name }` );
	const [ commit ] = scenario.state.preparedCommits;
	const pending = scenario.state.tags
		.filter( ( tag ) => tag.commit === commit )
		.map( ( { tag } ) => {
			const separator = tag.lastIndexOf( '@' );
			return {
				name: tag.slice( 0, separator ),
				version: tag.slice( separator + 1 ),
			};
		} );
	const alreadyUploaded = new Set(
		name.includes( 'partial-publish-resume' )
			? scenario.steps[ 0 ].uploads.map(
					( pkg ) => `${ pkg.name }@${ pkg.version }`
				)
			: []
	);
	const packages = pending.filter(
		( pkg ) => ! alreadyUploaded.has( `${ pkg.name }@${ pkg.version }` )
	);
	const caseRoot = join( root, name );
	const cwd = join( caseRoot, 'publish' );
	const registryDir = join( caseRoot, 'registry' );
	const logFile = join( caseRoot, 'commands.log' );
	const scenarioDir = join( baseline, 'scenarios', name );
	const uploads = new Map(
		scenario.state.uploads.map( ( row ) => [
			`${ row.name }@${ row.version }`,
			row,
		] )
	);
	mkdirSync( caseRoot );
	console.log(
		`${ name } ${ commit ?? 'no-op' } (${ packages.length } pending)`
	);

	if ( packages.length ) {
		checkout( join( scenarioDir, 'step-1/publish' ), cwd, commit );
	}
	let closed = false;
	const registry = await startRegistry( {
		port: Number( port ),
		token,
		stateDir: registryDir,
		snapshotDir,
		fixedTime: saved.inputs.fixedTime,
		offline: true,
	} );
	try {
		if ( packages.length ) {
			await run(
				'npm',
				[
					'ci',
					'--no-audit',
					'--no-fund',
					...( scenario.route === 'development'
						? [ '--legacy-peer-deps' ]
						: [] ),
				],
				{ cwd, env, logFile }
			);
		}
		const resultFile = join( caseRoot, 'archives.json' );
		await run(
			node,
			[
				'--input-type=module',
				'-e',
				`
			import { writeFileSync } from 'node:fs';
			import { packPackages } from ${ JSON.stringify( pathToFileURL( packer ).href ) };
			const [ cwd, commit, packages, output, result ] = process.argv.slice( 1 );
			const archives = await packPackages( cwd, commit, JSON.parse( packages ), output );
			writeFileSync( result, JSON.stringify( archives, null, '\\t' ) + '\\n' );
		`,
				cwd,
				commit ?? '',
				JSON.stringify( packages ),
				join( caseRoot, 'archives' ),
				resultFile,
			],
			{ cwd: caseRoot, env, logFile }
		);
		const archives = JSON.parse( readFileSync( resultFile, 'utf8' ) );
		assert.deepEqual(
			archives.map( ( { name: packageName, version } ) => ( {
				name: packageName,
				version,
			} ) ),
			packages
		);
		if ( packages.length ) {
			assert.equal( git( cwd, 'status', '--porcelain' ), '' );
		} else {
			assert( ! existsSync( join( caseRoot, 'archives' ) ) );
		}
		const comparisons = archives.map( ( pkg ) => {
			const reference = uploads.get( `${ pkg.name }@${ pkg.version }` );
			assert.equal( reference?.gitHead, commit );
			const bytes = readFileSync( pkg.path );
			assert.equal(
				`sha512-${ createHash( 'sha512' ).update( bytes ).digest( 'base64' ) }`,
				pkg.integrity
			);
			return {
				name: pkg.name,
				version: pkg.version,
				...compare(
					readFileSync(
						join( scenarioDir, 'registry', reference.tarball )
					),
					bytes
				),
			};
		} );
		writeFileSync(
			join( caseRoot, 'comparison.json' ),
			JSON.stringify( comparisons, null, '\t' ) + '\n'
		);

		assert.deepEqual( registry.snapshotMisses, [] );
		assert.deepEqual( registry.uploads, [] );
		await registry.close();
		closed = true;
		if ( ! packages.length ) {
			report.push( {
				name,
				commit: commit ?? null,
				pending: 0,
				consumers: [],
			} );
			continue;
		}
		const consumerRegistryDir = join( caseRoot, 'consumer-registry' );
		stageRegistry(
			join( scenarioDir, 'registry' ),
			consumerRegistryDir,
			packages,
			uploads,
			new Map(
				archives.map( ( pkg ) => [
					`${ pkg.name }@${ pkg.version }`,
					pkg,
				] )
			)
		);
		const consumerRegistry = await startRegistry( {
			port: Number( port ),
			token,
			stateDir: consumerRegistryDir,
			snapshotDir,
			fixedTime: saved.inputs.fixedTime,
			offline: true,
		} );
		const consumers = [];
		try {
			for ( const { name: consumer, version } of packages.filter(
				( item ) => CONSUMER_PACKAGES.includes( item.name )
			) ) {
				const dir = join( caseRoot, 'consumers', basename( consumer ) );
				const result = await checkConsumer( {
					dir,
					name: consumer,
					version,
					nodePath: node,
					env: {
						...env,
						NPM_CONFIG_CACHE: join( caseRoot, 'consumer-cache' ),
					},
					logFile,
				} );
				const typesPass =
					result.pass &&
					( await checkConsumerTypes( {
						dir,
						name: consumer,
						nodePath: node,
						compiler,
						env,
						logFile,
					} ) );
				consumers.push( { ...result, typesPass } );
			}
		} finally {
			await consumerRegistry.close();
		}
		assert.deepEqual( consumerRegistry.snapshotMisses, [] );
		assert.deepEqual( consumerRegistry.uploads, [] );
		report.push( {
			name,
			commit,
			pending: packages.length,
			lernaUploadsOutsidePreparedSet: Array.from( uploads.keys() ).filter(
				( key ) =>
					! pending.some(
						( pkg ) => key === `${ pkg.name }@${ pkg.version }`
					)
			),
			files: comparisons.reduce(
				( sum, item ) => sum + item.comparedFiles,
				0
			),
			bins: comparisons.reduce( ( sum, item ) => sum + item.bins, 0 ),
			unexplained: comparisons.flatMap(
				( { name: pkg, manifest, files } ) => [
					...manifest
						.filter(
							( item ) =>
								! (
									item.path[ 0 ] === 'devDependencies' &&
									typeof item.packed === 'string' &&
									item.packed.startsWith( 'file:' ) &&
									typeof item.lerna === 'string' &&
									item.lerna.startsWith( '^' )
								)
						)
						.map(
							( item ) => `${ pkg } ${ item.path.join( '.' ) }`
						),
					...files
						.filter(
							( item ) =>
								! item.npmBinMode && ! item.vipsCheckoutPath
						)
						.map( ( item ) => `${ pkg } ${ item.path }` ),
				]
			),
			manifestDifferences: comparisons.reduce(
				( sum, item ) => sum + item.manifest.length,
				0
			),
			fileDifferences: comparisons.reduce(
				( sum, item ) => sum + item.files.length,
				0
			),
			consumers,
		} );
		console.log( JSON.stringify( report.at( -1 ) ) );
	} finally {
		if ( ! closed ) {
			await registry.close();
		}
		writeFileSync(
			join( root, 'summary.json' ),
			JSON.stringify( report, null, '\t' ) + '\n'
		);
	}
}

if (
	report.some(
		( item ) =>
			item.unexplained?.length ||
			item.consumers.some(
				( consumer ) => ! consumer.pass || ! consumer.typesPass
			)
	)
) {
	process.exitCode = 1;
}
