import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import markdown from '../lib/markdown';

describe( 'Markdown output', () => {
	let dir: string;

	afterEach( () => rmSync( dir, { recursive: true, force: true } ) );

	it( 'keeps references to definitions in the output document', () => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		writeFileSync(
			doc,
			'<!-- START TOKEN(api) -->\n<!-- END TOKEN(api) -->\n\n[guide]: /guide\n'
		);

		markdown(
			{ toToken: true, useToken: 'api', output: doc },
			dir,
			doc,
			[ { name: 'a', description: 'See [guide].', tags: [] } ],
			null
		);

		expect( readFileSync( doc, 'utf8' ) ).toContain( 'See [guide].' );
	} );

	it.each( [
		{
			description: '[*.js][guide] and [*.css][guide]',
			expected: String.raw`[\*.js][guide] and [\*.css][guide]`,
		},
		{
			description: String.raw`[a\-b][] and ![a\-b][]`,
			expected: String.raw`[a\-b][] and ![a\-b][]`,
		},
		{
			description: '[Read *the ![guide]*][manual]',
			expected: '[Read _the ![guide]_][manual]',
		},
		{
			description: 'See [inter-\nnational][guide].',
			expected: 'See [international][guide].',
		},
		{
			description: '[API][guide][draft',
			expected: String.raw`[API][guide]\[draft`,
		},
		{
			description: '[www.example.com][guide]',
			expected: '[www.example.com][guide]',
		},
	] )(
		'formats link text in $description with a README definition',
		( { description, expected } ) => {
			dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
			const doc = join( dir, 'README.md' );
			writeFileSync(
				doc,
				[
					'## API',
					'## Links',
					'[guide]: /guide',
					'[manual]: /manual',
					String.raw`[a\-b]: /escaped`,
					'[a-b]: /plain',
				].join( '\n\n' ) + '\n'
			);

			const generate = () =>
				markdown(
					{ toSection: 'API', output: doc },
					dir,
					doc,
					[ { name: 'a', description, tags: [] } ],
					null
				);
			generate();
			const first = readFileSync( doc, 'utf8' );
			expect( first ).toContain( expected );
			generate();
			expect( readFileSync( doc, 'utf8' ) ).toBe( first );
		}
	);

	it( 'preserves handwritten links to generated definitions', () => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		const introduction = String.raw`See [guide] and \[guide].`;
		writeFileSync(
			doc,
			introduction +
				'\n\n<!-- START TOKEN(api) -->\n<!-- END TOKEN(api) -->\n'
		);

		markdown(
			{ toToken: true, useToken: 'api', output: doc },
			dir,
			doc,
			[ { name: 'a', description: '[guide]: /guide', tags: [] } ],
			null
		);

		const result = readFileSync( doc, 'utf8' );
		expect( result ).toContain( introduction );
		expect( result ).toContain( '[guide]: /guide' );
	} );

	it( 'preserves unresolved references and surrounding Markdown syntax', () => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		const syntax = [
			String.raw`[a\-b], [*guide*], \![guide], ![guide].`,
			'> [long\n> label]',
			'[a][b](/b)',
			'[outside ~emphasis] then~.',
			'[known][unfinished',
			'[known]: /known',
			'[later][unfinished',
		];
		writeFileSync(
			doc,
			[
				...syntax,
				'<!-- START TOKEN(api) -->',
				'<!-- END TOKEN(api) -->',
			].join( '\n\n' ) + '\n'
		);

		markdown(
			{ toToken: true, useToken: 'api', output: doc },
			dir,
			doc,
			[ { name: 'a', description: '[later]: /later', tags: [] } ],
			null
		);

		const result = readFileSync( doc, 'utf8' );
		expect( result ).toContain( syntax[ 0 ] );
		expect( result ).toContain( syntax[ 1 ] );
		expect( result ).toContain( syntax[ 2 ] );
		expect( result ).toContain( '[outside ~~emphasis] then~~.' );
		expect( result ).toContain( String.raw`\[known]\[unfinished` );
		expect( result ).toContain( String.raw`\[later]\[unfinished` );
	} );

	it( 'resolves references defined in examples and later tokens', () => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		writeFileSync(
			doc,
			[
				'<!-- START TOKEN(first) -->',
				'<!-- END TOKEN(first) -->',
				'<!-- START TOKEN(second) -->',
				'<!-- END TOKEN(second) -->',
			].join( '\n\n' ) + '\n'
		);
		const description =
			'Read [guide], [details], [guide][details], [*.js][details], and [*.css][details].';

		const generate = () => {
			markdown(
				{ toToken: true, useToken: 'first', output: doc },
				dir,
				doc,
				[
					{
						name: 'a',
						description,
						tags: [
							{
								tag: 'example',
								name: '',
								description: '[guide]: /guide',
							},
						],
					},
				],
				null
			);
			markdown(
				{ toToken: true, useToken: 'second', output: doc },
				dir,
				doc,
				[ { name: 'b', description: '[details]: /details', tags: [] } ],
				null
			);
		};
		generate();

		const result = readFileSync( doc, 'utf8' );
		expect( result ).toContain(
			String.raw`Read [guide], [details], [guide][details], [\*.js][details], and [\*.css][details].`
		);
		expect( result ).toContain( '[guide]: /guide' );
		expect( result ).toContain( '[details]: /details' );
		generate();
		expect( readFileSync( doc, 'utf8' ) ).toBe( result );
	} );

	it.each( [
		[ '--to-section', { toSection: 'API' } ],
		[ '--to-token', { toToken: true, useToken: 'api' } ],
	] )( 'keeps escaped reference labels with %s', ( _, options ) => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		writeFileSync(
			doc,
			[
				'## API',
				'<!-- START TOKEN(api) -->',
				'<!-- END TOKEN(api) -->',
				'## Links',
				String.raw`[a\]]: /guide`,
				'[a]: /another-guide',
			].join( '\n\n' ) + '\n'
		);

		const description = String.raw`See [a\]] and [a].`;
		const generate = () =>
			markdown(
				{ ...options, output: doc },
				dir,
				doc,
				[ { name: 'a', description, tags: [] } ],
				null
			);

		generate();
		const first = readFileSync( doc, 'utf8' );
		expect( first ).toContain( description );
		expect( first ).toContain( String.raw`[a\]]: /guide` );
		expect( first ).toContain( '[a]: /another-guide' );

		generate();
		expect( readFileSync( doc, 'utf8' ) ).toBe( first );
	} );

	it.each( [
		[ 'standalone', {}, '' ],
		[ '--to-section', { toSection: 'API' }, '## API\n' ],
		[
			'--to-token',
			{ toToken: true, useToken: 'api' },
			'<!-- START TOKEN(api) -->\n<!-- END TOKEN(api) -->\n',
		],
	] )(
		'resolves references across descriptions with %s',
		( _, options, initial ) => {
			dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
			const doc = join( dir, 'README.md' );
			writeFileSync( doc, initial );
			const symbols = [
				{
					name: 'a',
					description: 'See [guide] and \\[literal].',
					tags: [],
				},
				{ name: 'b', description: '[guide]: /guide', tags: [] },
			];
			const generate = () =>
				markdown(
					{ ...options, output: doc },
					dir,
					doc,
					symbols,
					null
				);

			generate();
			const first = readFileSync( doc, 'utf8' );
			expect( first ).toContain( 'See [guide] and \\[literal].' );
			expect( first.match( /^\[guide\]: .*$/gm ) ).toEqual( [
				'[guide]: /guide',
			] );

			generate();
			expect( readFileSync( doc, 'utf8' ) ).toBe( first );
		}
	);

	it( 'discards reference definitions from the replaced section', () => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		writeFileSync( doc, '## API\n\n[old]: /old\n' );

		const generate = () =>
			markdown(
				{ toSection: 'API', output: doc },
				dir,
				doc,
				[ { name: 'a', description: 'See [old].', tags: [] } ],
				null
			);

		generate();
		const first = readFileSync( doc, 'utf8' );
		expect( first ).toContain( 'See [old].' );
		expect( first ).not.toContain( '[old]: /old' );

		generate();
		expect( readFileSync( doc, 'utf8' ) ).toBe( first );
	} );

	it( 'preserves seven hashes when replacing a level-six section', () => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		writeFileSync( doc, '###### API\n\nOld content.\n\n## Next\n' );

		const generate = () =>
			markdown(
				{ toSection: 'API', output: doc },
				dir,
				doc,
				[ { name: 'a', description: 'Does a.', tags: [] } ],
				null
			);

		generate();
		const first = readFileSync( doc, 'utf8' );
		expect( first ).toContain( '####### a\n\nDoes a.' );
		expect( first ).toContain( '## Next' );
		expect( first ).not.toContain( 'Old content.' );

		generate();
		expect( readFileSync( doc, 'utf8' ) ).toBe( first );
	} );

	it.each( [
		[ '--to-section', { toSection: 'API' } ],
		[ '--to-token', { toToken: true, useToken: 'api' } ],
	] )( 'preserves GitHub alerts after a BOM with %s', ( _, options ) => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		const alert = '> [!NOTE]\n> Keep **this** alert.';
		const escaped = '> \\[!NOTE]\n> Keep this literal marker.';
		writeFileSync(
			doc,
			[
				`\uFEFF${ alert }`,
				'## API',
				'<!-- START TOKEN(api) -->',
				'<!-- END TOKEN(api) -->',
				'## Examples',
				escaped,
			].join( '\n\n' ) + '\n'
		);

		markdown(
			{ ...options, output: doc },
			dir,
			doc,
			[ { name: 'a', description: 'Does a.', tags: [] } ],
			null
		);

		const result = readFileSync( doc, 'utf8' );
		expect( result ).toContain( alert );
		expect( result ).toContain( escaped );
		expect( result ).toContain( '### a' );
	} );

	it.each( [
		[ 'standalone', {} ],
		[ '--to-section', { toSection: 'API' } ],
		[ '--to-token', { toToken: true, useToken: 'api' } ],
	] )( 'preserves generated GitHub alerts with %s', ( _, options ) => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		const doc = join( dir, 'README.md' );
		writeFileSync(
			doc,
			'## API\n\n<!-- START TOKEN(api) -->\n<!-- END TOKEN(api) -->\n'
		);

		const tightAlert =
			'> [!NOTE]\n> Read the inter-\n> national\n> [guide].';
		const looseAlert = '> [!TIP]\n>\n> Try **this**.';
		const escapedMarker = '> \\[!WARNING]';
		const description = [
			tightAlert,
			looseAlert,
			`${ escapedMarker }\n> Keep this literal marker.`,
			'[guide]: /guide',
		].join( '\n\n' );

		const generate = () =>
			markdown(
				{ ...options, output: doc },
				dir,
				doc,
				[ { name: 'a', description, tags: [] } ],
				null
			);

		generate();
		const result = readFileSync( doc, 'utf8' );
		expect( result ).toContain(
			'> [!NOTE]\n> Read the international [guide].'
		);
		expect( result ).toContain( looseAlert );
		expect( result ).toContain( escapedMarker );

		generate();
		expect( readFileSync( doc, 'utf8' ) ).toBe( result );
	} );
} );
