#!/usr/bin/env node
/**
 * Compares two rehearsal runs scenario by scenario.
 *
 * Usage: node tools/release/rehearsal/compare.mts <run A> <run B> [--scenario name]... [--out file]
 *
 * A run is a run directory or its `run.json`. The output lists differences
 * in step results, package versions, uploads, version and changelog commits,
 * package tags, dist-tags, packed artifacts and consumer installs. A `gitHead`
 * equal to the run's own version commit compares as `<version commit>`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values: options, positionals } = parseArgs( {
	allowPositionals: true,
	options: {
		scenario: { type: 'string', multiple: true },
		out: { type: 'string' },
	},
} );
if ( positionals.length !== 2 ) {
	process.stderr.write(
		'Usage: compare.mts <run A> <run B> [--scenario name]... [--out file]\n'
	);
	process.exit( 2 );
}

/**
 * Loads a run record.
 *
 * @param {string} location Run directory or run.json path.
 *
 * @return {{dir: string, run: Object}} Run.
 */
function load( location ) {
	const file = fs.statSync( location ).isDirectory()
		? path.join( location, 'run.json' )
		: location;
	return {
		dir: path.dirname( file ),
		run: JSON.parse( fs.readFileSync( file, 'utf8' ) ),
	};
}

/**
 * Lists the JSON paths where two values differ.
 *
 * @param {unknown} a      Value.
 * @param {unknown} b      Value.
 * @param {string}  prefix Path so far.
 *
 * @return {Array<{path: string, a: unknown, b: unknown}>} Differences.
 */
function deepDiff( a, b, prefix = '' ) {
	if ( a === b ) {
		return [];
	}
	const isObject = ( value ) => value && typeof value === 'object';
	if (
		! isObject( a ) ||
		! isObject( b ) ||
		Array.isArray( a ) !== Array.isArray( b )
	) {
		return [ { path: prefix || '.', a, b } ];
	}
	const keys = [
		...new Set( [ ...Object.keys( a ), ...Object.keys( b ) ] ),
	].sort();
	return keys.flatMap( ( key ) =>
		deepDiff( a[ key ], b[ key ], `${ prefix }.${ key }` )
	);
}

/**
 * Compares two sets of strings.
 *
 * @param {Iterable<string>} a Set A.
 * @param {Iterable<string>} b Set B.
 *
 * @return {{onlyA: string[], onlyB: string[]}} Differences.
 */
function setDiff( a, b ) {
	const left = new Set( a );
	const right = new Set( b );
	return {
		onlyA: [ ...left ].filter( ( item ) => ! right.has( item ) ).sort(),
		onlyB: [ ...right ].filter( ( item ) => ! left.has( item ) ).sort(),
	};
}

const show = ( value ) => {
	const text = JSON.stringify( value );
	return text === undefined
		? 'absent'
		: `\`${ text.length > 120 ? `${ text.slice( 0, 117 ) }...` : text }\``;
};

/**
 * Finds the version and changelog commits a scenario pushed to its release branch.
 *
 * @param {Object} scenario Scenario record.
 *
 * @return {{version: ?Object, changelog: ?Object}} Commits.
 */
function releaseCommits( scenario ) {
	const all = Object.values( scenario.state.branchCommits ).flat();
	const [ prepared ] = scenario.state.preparedCommits;
	return {
		version: all.find( ( c ) => c.commit === prepared ) ?? null,
		changelog:
			all.find( ( c ) =>
				c.message.startsWith( 'Update changelog files' )
			) ?? null,
	};
}

/**
 * Compares two scenario records.
 *
 * @param {Object} a    Scenario from run A.
 * @param {Object} b    Scenario from run B.
 * @param {string} dirA Run A directory.
 * @param {string} dirB Run B directory.
 *
 * @return {string[]} Markdown lines describing differences.
 */
function compareScenario( a, b, dirA, dirB ) {
	const out = [];
	const item = ( text ) => out.push( `- ${ text }` );
	const steps = ( s ) =>
		s.steps
			.map( ( step ) => ( step.skipped ? 'skipped' : step.code ) )
			.join( ', ' );
	if ( steps( a ) !== steps( b ) ) {
		item( `Step exit statuses: A ${ steps( a ) }, B ${ steps( b ) }.` );
	}

	const versions = setDiff(
		a.state.tags.map( ( t ) => t.tag ),
		b.state.tags.map( ( t ) => t.tag )
	);
	for ( const tag of versions.onlyA ) {
		item( `Package tag only in A: \`${ tag }\`.` );
	}
	for ( const tag of versions.onlyB ) {
		item( `Package tag only in B: \`${ tag }\`.` );
	}
	const uploads = setDiff(
		a.state.uploads.map( ( u ) => `${ u.name }@${ u.version }` ),
		b.state.uploads.map( ( u ) => `${ u.name }@${ u.version }` )
	);
	for ( const id of uploads.onlyA ) {
		item( `Upload only in A: \`${ id }\`.` );
	}
	for ( const id of uploads.onlyB ) {
		item( `Upload only in B: \`${ id }\`.` );
	}

	const commitsA = releaseCommits( a );
	const commitsB = releaseCommits( b );
	for ( const kind of [ 'version', 'changelog' ] ) {
		const left = commitsA[ kind ];
		const right = commitsB[ kind ];
		if ( ! left || ! right ) {
			if ( left || right ) {
				item( `${ kind } commit only in ${ left ? 'A' : 'B' }.` );
			}
			continue;
		}
		if ( left.message !== right.message ) {
			item( `${ kind } commit messages differ.` );
		}
		const filesA = new Map( left.files.map( ( f ) => [ f.path, f.blob ] ) );
		const filesB = new Map(
			right.files.map( ( f ) => [ f.path, f.blob ] )
		);
		const changed = setDiff( filesA.keys(), filesB.keys() );
		for ( const file of changed.onlyA ) {
			item( `${ kind } commit changes \`${ file }\` only in A.` );
		}
		for ( const file of changed.onlyB ) {
			item( `${ kind } commit changes \`${ file }\` only in B.` );
		}
		for ( const [ file, blob ] of filesA ) {
			if ( filesB.has( file ) && filesB.get( file ) !== blob ) {
				item(
					`${ kind } commit writes different content to \`${ file }\` (A \`${ blob.slice(
						0,
						12
					) }\`, B \`${ filesB.get( file ).slice( 0, 12 ) }\`).`
				);
			}
		}
		if ( left.tree === right.tree && left.commit !== right.commit ) {
			item(
				`${ kind } commits have the same tree with different commit IDs (A \`${ left.commit.slice(
					0,
					12
				) }\`, B \`${ right.commit.slice( 0, 12 ) }\`).`
			);
		}
	}

	const tagsB = new Map( b.state.tags.map( ( t ) => [ t.tag, t ] ) );
	for ( const tagA of a.state.tags ) {
		const tagB = tagsB.get( tagA.tag );
		if ( ! tagB ) {
			continue;
		}
		if (
			tagA.annotated !== tagB.annotated ||
			tagA.message !== tagB.message
		) {
			item(
				`Tag \`${ tagA.tag }\` differs: A annotated ${ tagA.annotated } ${ show(
					tagA.message
				) }, B annotated ${ tagB.annotated } ${ show( tagB.message ) }.`
			);
		}
		const targetA =
			tagA.commit === commitsA.version?.commit
				? 'version commit'
				: tagA.commit;
		const targetB =
			tagB.commit === commitsB.version?.commit
				? 'version commit'
				: tagB.commit;
		if ( targetA !== targetB ) {
			item(
				`Tag \`${ tagA.tag }\` targets A ${ targetA }, B ${ targetB }.`
			);
		}
	}

	for ( const [ name, stateA ] of Object.entries( a.state.registryState ) ) {
		const stateB = b.state.registryState[ name ];
		if ( stateB ) {
			for ( const difference of deepDiff(
				stateA.distTags,
				stateB.distTags
			) ) {
				item(
					`dist-tag \`${ name }\` ${ difference.path }: A ${ show(
						difference.a
					) }, B ${ show( difference.b ) }.`
				);
			}
		}
	}

	const artifactsB = new Map(
		b.state.artifacts.map( ( x ) => [ `${ x.name }@${ x.version }`, x ] )
	);
	for ( const artifactA of a.state.artifacts ) {
		const id = `${ artifactA.name }@${ artifactA.version }`;
		const artifactB = artifactsB.get( id );
		if ( ! artifactB ) {
			continue;
		}
		const summaryA = JSON.parse(
			fs.readFileSync(
				path.join( dirA, 'scenarios', a.name, artifactA.summary ),
				'utf8'
			)
		);
		const summaryB = JSON.parse(
			fs.readFileSync(
				path.join( dirB, 'scenarios', b.name, artifactB.summary ),
				'utf8'
			)
		);
		const normalize = ( manifest, commit ) =>
			manifest?.gitHead === commit
				? { ...manifest, gitHead: '<version commit>' }
				: manifest;
		for ( const difference of deepDiff(
			normalize( summaryA.manifest, commitsA.version?.commit ),
			normalize( summaryB.manifest, commitsB.version?.commit )
		) ) {
			item(
				`\`${ id }\` manifest ${ difference.path }: A ${ show(
					difference.a
				) }, B ${ show( difference.b ) }.`
			);
		}
		const filesA = new Map( summaryA.files.map( ( f ) => [ f.path, f ] ) );
		const filesB = new Map( summaryB.files.map( ( f ) => [ f.path, f ] ) );
		const paths = setDiff( filesA.keys(), filesB.keys() );
		for ( const file of paths.onlyA ) {
			item( `\`${ id }\` file only in A: \`${ file }\`.` );
		}
		for ( const file of paths.onlyB ) {
			item( `\`${ id }\` file only in B: \`${ file }\`.` );
		}
		for ( const [ file, entryA ] of filesA ) {
			const entryB = filesB.get( file );
			if ( ! entryB || file === 'package.json' ) {
				continue;
			}
			if ( entryA.mode !== entryB.mode ) {
				item(
					`\`${ id }\` \`${ file }\` mode A ${ entryA.mode }, B ${ entryB.mode }.`
				);
			}
			if ( entryA.sha256 !== entryB.sha256 ) {
				item( `\`${ id }\` \`${ file }\` content differs.` );
			}
		}
	}

	const consumersB = new Map(
		( b.consumers ?? [] ).map( ( c ) => [ c.name, c ] )
	);
	for ( const consumerA of a.consumers ?? [] ) {
		const consumerB = consumersB.get( consumerA.name );
		if ( consumerB && consumerA.pass !== consumerB.pass ) {
			item(
				`Consumer install of \`${ consumerA.name }\`: A ${
					consumerA.pass ? 'passes' : 'fails'
				}, B ${ consumerB.pass ? 'passes' : 'fails' }.`
			);
		}
	}
	return out;
}

const left = load( positionals[ 0 ] );
const right = load( positionals[ 1 ] );
const lines = [
	`# Rehearsal comparison`,
	'',
	`A: \`${ left.run.runId }\`, CLI \`${ left.run.inputs.cliCommit }\` (${ left.run.inputs.cliDescription }).`,
	'',
	`B: \`${ right.run.runId }\`, CLI \`${ right.run.inputs.cliCommit }\` (${ right.run.inputs.cliDescription }).`,
	'',
];
for ( const difference of deepDiff(
	{ ...left.run.inputs, cliCommit: null, cliDescription: null },
	{ ...right.run.inputs, cliCommit: null, cliDescription: null }
) ) {
	lines.push(
		`- Input ${ difference.path } differs: A ${ show( difference.a ) }, B ${ show(
			difference.b
		) }.`
	);
}
for ( const key of [ 'node', 'npm' ] ) {
	if (
		left.run.toolchain[ key ]?.version !==
		right.run.toolchain[ key ]?.version
	) {
		lines.push(
			`- ${ key } differs: A ${ left.run.toolchain[ key ]?.version }, B ${ right.run.toolchain[ key ]?.version }.`
		);
	}
}
if ( left.run.snapshot?.listingSha256 !== right.run.snapshot?.listingSha256 ) {
	lines.push(
		'- The registry snapshots differ. Results can differ because the runs read different public metadata.'
	);
}
for ( const scenarioA of left.run.scenarios ) {
	if ( options.scenario && ! options.scenario.includes( scenarioA.name ) ) {
		continue;
	}
	const scenarioB = right.run.scenarios.find(
		( s ) => s.name === scenarioA.name
	);
	lines.push( '', `## ${ scenarioA.name }`, '' );
	if ( ! scenarioB ) {
		lines.push( 'Not in B.' );
		continue;
	}
	const skipped = [ scenarioA, scenarioB ].find(
		( s ) => s.unsupported || s.error
	);
	if ( skipped ) {
		lines.push(
			`Not compared: ${ skipped === scenarioA ? 'A' : 'B' } ${
				skipped.unsupported
					? `did not run it (${ skipped.unsupported })`
					: 'has a harness error'
			}.`
		);
		continue;
	}
	const differences = compareScenario(
		scenarioA,
		scenarioB,
		left.dir,
		right.dir
	);
	lines.push(
		...( differences.length ? differences : [ 'No differences.' ] )
	);
}
const output = lines.join( '\n' ) + '\n';
if ( options.out ) {
	fs.writeFileSync( options.out, output );
} else {
	process.stdout.write( output );
}
