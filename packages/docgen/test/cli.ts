import { spawnSync } from 'node:child_process';
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const CLI = fileURLToPath( new URL( '../bin/cli.js', import.meta.url ) );

describe( 'CLI', () => {
	let project: string;

	beforeEach( () => {
		project = mkdtempSync( join( tmpdir(), 'docgen-cli-' ) );
		writeFileSync(
			join( project, 'src.js' ),
			[
				'/** Lowercase. */',
				'export const alpha = 1;',
				'/** Uppercase. */',
				'export const Beta = 2;',
				'/** Unstable. */',
				'export const gammaUnstable = 3;',
			].join( '\n' )
		);
	} );

	afterEach( () => {
		rmSync( project, { recursive: true, force: true } );
	} );

	const run = ( ...args: string[] ) =>
		spawnSync( process.execPath, [ CLI, ...args ], {
			cwd: project,
			encoding: 'utf8',
		} );

	const headings = ( file: string ) =>
		readFileSync( join( project, file ), 'utf8' )
			.split( '\n' )
			.filter( ( line ) => line.startsWith( '## ' ) );

	it.each( [
		[ '[A-Z]', [ '## alpha' ] ],
		[ '/unstable/i', [ '## alpha', '## Beta' ] ],
		[ '-|^alpha$', [ '## Beta', '## gammaUnstable' ] ],
	] )( 'ignores symbols matching %s', ( pattern, expected ) => {
		expect(
			run( 'src.js', '--output', 'api.md', '--ignore', pattern )
		).toHaveProperty( 'status', 0 );
		expect( headings( 'api.md' ) ).toEqual( expected );
	} );

	it.each( [
		[ '--debug=true', true ],
		[ '--debug= false ', false ],
		[ '--no-debug', false ],
		[ '--no-debug=false', true ],
	] )( 'treats %s as a boolean assignment', ( flag, enabled ) => {
		expect( run( 'src.js', '--output', 'api.md', flag ) ).toHaveProperty(
			'status',
			0
		);
		expect( existsSync( join( project, 'src-ast.json' ) ) ).toBe( enabled );
	} );

	it( 'embeds the documentation between the tokens', () => {
		const file = join( project, 'README.md' );
		writeFileSync(
			file,
			'<!-- START TOKEN(API) -->\nold\n<!-- END TOKEN(API) -->\n'
		);

		expect(
			run(
				'src.js',
				'--output',
				'README.md',
				'--to-token',
				'--use-token',
				'API'
			)
		).toHaveProperty( 'status', 0 );

		const content = readFileSync( file, 'utf8' );
		expect( content ).not.toContain( 'old' );
		expect( content ).toContain( '## alpha' );
	} );

	it.each( [
		[ [ '--to-token' ], 'The --to-token option requires --output.' ],
		[
			[ '--to-section', 'API' ],
			'The --to-section option requires --output.',
		],
		[
			[ '--use-token', 'API', '--output', 'api.md' ],
			'The --use-token option requires --to-token.',
		],
		[ [ '--output=' ], 'The --output option requires a value.' ],
		[ [ '--debug=yes' ], 'The --debug option accepts true or false.' ],
		[ [ '--ignore', '(' ], 'is not a valid regular expression' ],
		[ [ '--help' ], "Unknown option '--help'" ],
	] )( 'rejects %j', ( args, message ) => {
		const result = run( 'src.js', ...args );
		expect( result.status ).toBe( 1 );
		expect( result.stderr ).toContain( message );
	} );
} );
