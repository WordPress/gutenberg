import { describe, expect, it } from 'vitest';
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
} );
