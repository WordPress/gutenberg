import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import markdown from '../lib/markdown';
import formatter from '../lib/markdown/formatter';

const formatTags = ( tags ) =>
	formatter(
		'/home/my-path',
		'/home/my-path/docs-api.md',
		[
			{
				path: '/home/my-path/docs-code.js',
				description: 'My declaration example.',
				tags,
				name: 'myDeclaration',
				lineStart: 1,
				lineEnd: 2,
			},
		],
		'API docs'
	);

const expectedDocs = ( sections ) =>
	`# API docs

## myDeclaration

My declaration example.
${ sections }
`;

describe( 'Formatter', () => {
	it.each( [
		[ 'See [https://example.com].', 'See \\[<https://example.com>].' ],
		[
			'> [!NOTE]\n> See https&#58;//example.com for inter-\n> national news.',
			'> [!NOTE]\n> See <https://example.com> for international news.',
		],
	] )( 'formats autolinks in %s', ( description, expected ) => {
		const docs = formatter( '', '', [
			{ name: 'example', description, tags: [] },
		] );

		expect( docs.trim() ).toBe( '# example\n\n' + expected );
	} );

	it( 'returns markdown', () => {
		const rootDir = '/home/my-path';
		const docPath = '/home/my-path/docs';
		const docs = formatter(
			rootDir,
			docPath + '-api.md',
			[
				{
					path: docPath + '-code.js',
					description: `My declaration example.
Client-side hyphen-
ation.

Code:

\`\`\`js
const myCode = 'code';
\`\`\`

Unordered Lists:

-   List Item.
-   List Item.
    List Item.

Ordered Lists:

1.  List Item.
2.  List Item.
    List Item.
`,
					tags: [
						{
							tag: 'param',
							description: 'First declaration parameter.',
							type: 'number',
							name: 'firstParam',
						},
						{
							tag: 'return',
							name: 'The',
							description: 'result of the declaration.',
							type: 'number',
						},
					],
					name: 'myDeclaration',
					lineStart: 1,
					lineEnd: 2,
				},
			],
			'API docs'
		);
		expect( docs ).toBe(
			`# API docs

## myDeclaration

My declaration example. Client-side hyphenation.

Code:

\`\`\`js
const myCode = 'code';
\`\`\`

Unordered Lists:

-   List Item.
-   List Item. List Item.

Ordered Lists:

1.  List Item.
2.  List Item. List Item.


*Parameters*

- *firstParam* \`number\`: First declaration parameter.

*Returns*

- \`number\`: The result of the declaration.
`
		);
	} );

	it.each( [ '*', '-', '1.' ] )(
		'nests %s list items in a tag description under the tag item',
		( marker ) => {
			const docs = formatter(
				'/home/my-path',
				'/home/my-path/docs-api.md',
				[
					{
						path: '/home/my-path/docs-code.js',
						description: 'My declaration example.',
						tags: [
							{
								tag: 'param',
								description: `Handle content as blocks or inline content.
${ marker } 'AUTO': Decide based on the content passed.
${ marker } 'INLINE': Always handle as inline content,
and return string.`,
								type: 'string',
								name: 'mode',
							},
						],
						name: 'myDeclaration',
						lineStart: 1,
						lineEnd: 2,
					},
				],
				'API docs'
			);
			expect( docs ).toBe(
				`# API docs

## myDeclaration

My declaration example.


*Parameters*

- *mode* \`string\`: Handle content as blocks or inline content.
  ${ marker } 'AUTO': Decide based on the content passed.
  ${ marker } 'INLINE': Always handle as inline content, and return string.
`
			);
		}
	);

	it( 'joins list item lines in Type and Type Definition descriptions', () => {
		const docs = formatTags( [
			{
				tag: 'type',
				description: `Modes:
- 'AUTO': Decide.
- 'INLINE': Inline.`,
				type: 'string',
				name: '',
			},
			{
				tag: 'typedef',
				description: `Modes:
- 'AUTO': Decide.
- 'INLINE': Inline.`,
				type: 'string',
				name: 'Mode',
			},
		] );
		expect( docs ).toBe(
			expectedDocs( `

*Type*

- \`string\`Modes: - 'AUTO': Decide. - 'INLINE': Inline.

*Type Definition*

- *Mode* \`string\`: Modes: - 'AUTO': Decide. - 'INLINE': Inline.` )
		);
	} );

	it.each( [
		[
			'Parameters',
			'- *credits* `string`:',
			{ tag: 'param', type: 'string', name: 'credits' },
		],
		[ 'Returns', '- `string`:', { tag: 'return', type: 'string' } ],
		[
			'Properties',
			'- *credits* `string`:',
			{ tag: 'property', type: 'string', name: 'credits' },
		],
	] )(
		'joins a %s description line that starts with a number other than 1',
		( section, itemStart, tag ) => {
			// A `@return` tag's first word is parsed as its name.
			const description =
				tag.tag === 'return'
					? {
							name: 'Released',
							description: 'in\n2024. Credits to the project.',
						}
					: {
							description:
								'Released in\n2024. Credits to the project.',
						};
			const docs = formatTags( [ { ...tag, ...description } ] );
			expect( docs ).toBe(
				expectedDocs( `

*${ section }*

${ itemStart } Released in 2024. Credits to the project.` )
			);
		}
	);

	it( 'nests ordered list items with any number after a list item that starts at 1', () => {
		const docs = formatTags( [
			{
				tag: 'param',
				description: `Modes:
1. 'AUTO': Decide.
2. 'INLINE': Inline.`,
				type: 'string',
				name: 'mode',
			},
		] );
		expect( docs ).toBe(
			expectedDocs( `

*Parameters*

- *mode* \`string\`: Modes:
  1. 'AUTO': Decide.
  2. 'INLINE': Inline.` )
		);
	} );
} );

describe( 'Markdown output', () => {
	let dir;
	let doc;

	beforeEach( () => {
		dir = mkdtempSync( join( tmpdir(), 'docgen-' ) );
		doc = join( dir, 'README.md' );
	} );

	afterEach( () => rmSync( dir, { recursive: true, force: true } ) );

	const generate = ( options, description = 'Does a.' ) => {
		markdown(
			{ ...options, output: doc },
			dir,
			doc,
			[ { name: 'a', description, tags: [] } ],
			null
		);
		return readFileSync( doc, 'utf8' );
	};

	it( 'preserves seven hashes when replacing a level-six section', () => {
		writeFileSync( doc, '###### API\n\nOld content.\n\n## Next\n' );

		const first = generate( { toSection: 'API' } );
		expect( first ).toContain( '####### a\n\nDoes a.' );
		expect( first ).toContain( '## Next' );
		expect( first ).not.toContain( 'Old content.' );

		expect( generate( { toSection: 'API' } ) ).toBe( first );
	} );

	it.each( [
		[ '--to-section', { toSection: 'API' } ],
		[ '--to-token', { toToken: true, useToken: 'api' } ],
	] )( 'preserves GitHub alerts after a BOM with %s', ( _, options ) => {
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

		const result = generate( options );
		expect( result ).toContain( alert );
		expect( result ).toContain( escaped );
		expect( result ).toContain( '### a' );
	} );

	it.each( [
		[ 'standalone', {} ],
		[ '--to-section', { toSection: 'API' } ],
		[ '--to-token', { toToken: true, useToken: 'api' } ],
	] )( 'preserves generated GitHub alerts with %s', ( _, options ) => {
		writeFileSync(
			doc,
			'## API\n\n<!-- START TOKEN(api) -->\n<!-- END TOKEN(api) -->\n'
		);

		const tightAlert = '> [!NOTE]\n> Read the inter-\n> national\n> news.';
		const looseAlert = '> [!TIP]\n>\n> Try **this**.';
		const escapedMarker = '> \\[!WARNING]';
		const description = [
			tightAlert,
			looseAlert,
			`${ escapedMarker }\n> Keep this literal marker.`,
		].join( '\n\n' );

		const result = generate( options, description );
		expect( result ).toContain(
			'> [!NOTE]\n> Read the international news.'
		);
		expect( result ).toContain( looseAlert );
		expect( result ).toContain( escapedMarker );

		expect( generate( options, description ) ).toBe( result );
	} );
} );
