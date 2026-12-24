import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
	getBlockType,
	serialize,
} from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import * as paragraphBlock from '@wordpress/block-library/build-module/paragraph/index.mjs';
import * as imageBlock from '@wordpress/block-library/build-module/image/index.mjs';
import * as groupBlock from '@wordpress/block-library/build-module/group/index.mjs';
import {
	diffRevisionContent,
	diffRevisionHTML,
	type DiffBlock,
	type RevisionDiffStatus,
} from '../block-diff';
import {
	registerDiffFormatTypes,
	unregisterDiffFormatTypes,
} from '../diff-format-types';

interface NormalizedBlock {
	name: string;
	attributes: Record< string, unknown > & {
		__revisionDiffStatus?: RevisionDiffStatus;
	};
	innerBlocks: NormalizedBlock[];
}

/**
 * Convert blocks to a normalized format for comparison.
 * Converts RichTextData to HTML strings, similar to E2E test utils.
 * Always includes __revisionDiffStatus so we can verify its absence.
 *
 * @param blocks The blocks to normalize.
 * @return Normalized blocks with RichTextData converted to strings.
 */
function normalizeBlockTree( blocks: DiffBlock[] ): NormalizedBlock[] {
	return blocks.map( ( block ) => {
		const attributes = Object.fromEntries(
			Object.entries( block.attributes ).map( ( [ key, value ] ) => {
				if ( value instanceof RichTextData ) {
					return [ key, value.toHTMLString() ];
				}
				return [ key, value ];
			} )
		);
		return {
			name: block.name,
			attributes: {
				...attributes,
				__revisionDiffStatus: block.__revisionDiffStatus,
			},
			innerBlocks: normalizeBlockTree( block.innerBlocks ),
		};
	} );
}

describe( 'diffRevisionContent', () => {
	beforeAll( () => {
		// Register actual core blocks for testing.
		if ( ! getBlockType( 'core/paragraph' ) ) {
			registerBlockType(
				{
					...paragraphBlock.metadata,
					name: paragraphBlock.name,
				} as never,
				paragraphBlock.settings as never
			);
		}
		if ( ! getBlockType( 'core/group' ) ) {
			registerBlockType(
				{ ...groupBlock.metadata, name: groupBlock.name } as never,
				groupBlock.settings as never
			);
		}

		if ( ! getBlockType( 'core/image' ) ) {
			registerBlockType(
				{ ...imageBlock.metadata, name: imageBlock.name } as never,
				imageBlock.settings as never
			);
		}

		registerDiffFormatTypes();
	} );

	afterAll( () => {
		if ( getBlockType( 'core/paragraph' ) ) {
			unregisterBlockType( 'core/paragraph' );
		}
		if ( getBlockType( 'core/group' ) ) {
			unregisterBlockType( 'core/group' );
		}

		if ( getBlockType( 'core/image' ) ) {
			unregisterBlockType( 'core/image' );
		}

		unregisterDiffFormatTypes();
	} );

	describe( 'image comparisons', () => {
		const image = ( attributes: Record< string, unknown > = {} ) =>
			serialize( [
				createBlock( 'core/image', {
					url: 'before.jpg',
					...attributes,
				} ),
			] );

		it( 'keeps the caption diff separate from the two image previews', () => {
			const [ block ] = diffRevisionContent(
				image( { url: 'after.jpg', caption: 'New' } ),
				image( { caption: 'Old' } )
			);
			expect( block.__revisionDiffStatus?.imageComparison ).toMatchObject(
				{
					before: { attributes: { url: 'before.jpg', caption: '' } },
					after: { attributes: { url: 'after.jpg', caption: '' } },
				}
			);
			expect(
				block.__revisionDiffStatus?.changedAttributes?.url
			).toBeDefined();
			const caption = normalizeBlockTree( [ block ] )[ 0 ].attributes
				.caption;
			expect( caption ).toContain( '>Old</del>' );
			expect( caption ).toContain( '>New</ins>' );
		} );

		it.each( [
			{ aspectRatio: '1', scale: 'cover' },
			{ width: '240px' },
			{ style: { border: { radius: '20px' } } },
			{ style: { color: { duotone: 'var:preset|duotone|grayscale' } } },
			{ className: 'is-style-rounded' },
		] )(
			'compares a change to the image appearance (%j)',
			( attributes ) => {
				const [ block ] = diffRevisionContent(
					image( attributes ),
					image()
				);
				expect(
					block.__revisionDiffStatus?.imageComparison?.after
						.attributes
				).toMatchObject( attributes );
			}
		);

		it.each( [
			{ caption: 'New caption' },
			{ alt: 'New description' },
			{ align: 'right' },
			{ style: { spacing: { margin: { top: '1em' } } } },
		] )(
			'skips comparison for a text or layout change (%j)',
			( attributes ) => {
				const [ block ] = diffRevisionContent(
					image( attributes ),
					image()
				);
				expect( block.__revisionDiffStatus?.status ).toBe( 'modified' );
				expect(
					block.__revisionDiffStatus?.imageComparison
				).toBeUndefined();
			}
		);

		it( 'requires a source URL for both images', () => {
			for ( const [ current, previous ] of [
				[ image( { url: '' } ), image() ],
				[ image(), image( { url: ' ' } ) ],
			] ) {
				const [ block ] = diffRevisionContent( current, previous );
				expect( block.__revisionDiffStatus?.status ).toBe( 'modified' );
				expect(
					block.__revisionDiffStatus?.imageComparison
				).toBeUndefined();
			}
		} );

		it( 'leaves added and removed images unpaired', () => {
			expect(
				diffRevisionContent( image(), '' )[ 0 ].__revisionDiffStatus
			).toEqual( { status: 'added' } );
			expect(
				diffRevisionContent( '', image() )[ 0 ].__revisionDiffStatus
			).toEqual( { status: 'removed' } );
		} );
	} );

	it( 'marks all blocks as added when no previous content', () => {
		const current = serialize( [
			createBlock( 'core/paragraph', { content: 'Hello' } ),
		] );
		const blocks = diffRevisionContent( current, '' );

		expect( normalizeBlockTree( blocks ) ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Hello',
					__revisionDiffStatus: { status: 'added' },
				},
			},
		] );
	} );

	it( 'marks all blocks as removed when no current content', () => {
		const previous = serialize( [
			createBlock( 'core/paragraph', { content: 'Hello' } ),
		] );
		const blocks = diffRevisionContent( '', previous );

		expect( normalizeBlockTree( blocks ) ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Hello',
					__revisionDiffStatus: { status: 'removed' },
				},
			},
		] );
	} );

	it( 'leaves unchanged blocks unmarked', () => {
		const content = serialize( [
			createBlock( 'core/paragraph', { content: 'Hello' } ),
		] );
		const blocks = diffRevisionContent( content, content );

		expect( normalizeBlockTree( blocks ) ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Hello',
					__revisionDiffStatus: undefined,
				},
			},
		] );
	} );

	it( 'detects changed paragraph content as modified', () => {
		const previous = serialize( [
			createBlock( 'core/paragraph', { content: 'Hello' } ),
		] );
		const current = serialize( [
			createBlock( 'core/paragraph', { content: 'World' } ),
		] );
		const blocks = diffRevisionContent( current, previous );

		expect( normalizeBlockTree( blocks ) ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					__revisionDiffStatus: {
						status: 'modified',
					},
				},
			},
		] );
	} );

	it( 'uses LCS so only changed blocks are marked', () => {
		const previous = serialize( [
			createBlock( 'core/paragraph', { content: 'A' } ),
			createBlock( 'core/paragraph', { content: 'B' } ),
		] );
		const current = serialize( [
			createBlock( 'core/paragraph', { content: 'NEW' } ),
			createBlock( 'core/paragraph', { content: 'A' } ),
			createBlock( 'core/paragraph', { content: 'B' } ),
		] );
		const blocks = diffRevisionContent( current, previous );

		expect( normalizeBlockTree( blocks ) ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'NEW',
					__revisionDiffStatus: { status: 'added' },
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'A',
					__revisionDiffStatus: undefined,
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'B',
					__revisionDiffStatus: undefined,
				},
			},
		] );
	} );

	it( 'handles two blocks added above a slightly modified paragraph', () => {
		const previous = serialize( [
			createBlock( 'core/paragraph', {
				content: 'This is some existing content',
			} ),
		] );
		const current = serialize( [
			createBlock( 'core/paragraph', { content: 'First new block' } ),
			createBlock( 'core/paragraph', { content: 'Second new block' } ),
			createBlock( 'core/paragraph', {
				content: 'This is some modified content',
			} ),
		] );
		const blocks = diffRevisionContent( current, previous );
		const normalized = normalizeBlockTree( blocks );

		// Post-LCS pairing detects similar blocks and marks them as modified.
		// Added blocks between the removed and added positions mean the
		// modified block stays at the added position to preserve the
		// current revision's layout.
		expect( normalized ).toHaveLength( 3 );
		expect( normalized ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'First new block',
					__revisionDiffStatus: { status: 'added' },
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Second new block',
					__revisionDiffStatus: { status: 'added' },
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					// Inline diff: "existing" → "modified"
					content:
						'This is some <del aria-describedby="revision-diff-removed-desc" class="revision-diff-removed">existing</del><ins aria-describedby="revision-diff-added-desc" class="revision-diff-added">modified</ins> content',
					__revisionDiffStatus: {
						status: 'modified',
					},
				},
			},
		] );
	} );

	it( 'handles inner block changes without marking parent', () => {
		const previous = serialize( [
			createBlock( 'core/group', {}, [
				createBlock( 'core/paragraph', { content: 'A' } ),
			] ),
		] );
		const current = serialize( [
			createBlock( 'core/group', {}, [
				createBlock( 'core/paragraph', { content: 'A' } ),
				createBlock( 'core/paragraph', { content: 'B' } ),
			] ),
		] );
		const blocks = diffRevisionContent( current, previous );

		expect( normalizeBlockTree( blocks ) ).toMatchObject( [
			{
				name: 'core/group',
				attributes: {
					__revisionDiffStatus: undefined,
				},
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: {
							content: 'A',
							__revisionDiffStatus: undefined,
						},
					},
					{
						name: 'core/paragraph',
						attributes: {
							content: 'B',
							__revisionDiffStatus: { status: 'added' },
						},
					},
				],
			},
		] );
	} );

	it( 'handles removed inner blocks', () => {
		const previous = serialize( [
			createBlock( 'core/group', {}, [
				createBlock( 'core/paragraph', { content: 'A' } ),
				createBlock( 'core/paragraph', { content: 'B' } ),
			] ),
		] );
		const current = serialize( [
			createBlock( 'core/group', {}, [
				createBlock( 'core/paragraph', { content: 'A' } ),
			] ),
		] );
		const blocks = diffRevisionContent( current, previous );

		expect( normalizeBlockTree( blocks ) ).toMatchObject( [
			{
				name: 'core/group',
				attributes: {
					__revisionDiffStatus: undefined,
				},
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: {
							content: 'A',
							__revisionDiffStatus: undefined,
						},
					},
					{
						name: 'core/paragraph',
						attributes: {
							content: 'B',
							__revisionDiffStatus: { status: 'removed' },
						},
					},
				],
			},
		] );
	} );

	it( 'returns empty array for empty content', () => {
		const blocks = diffRevisionContent( '', '' );
		expect( blocks ).toEqual( [] );
	} );

	it( 'handles two blocks that swapped positions', () => {
		const previous = serialize( [
			createBlock( 'core/paragraph', { content: 'First block content' } ),
			createBlock( 'core/paragraph', {
				content: 'Second block content',
			} ),
		] );
		const current = serialize( [
			createBlock( 'core/paragraph', {
				content: 'Second block content',
			} ),
			createBlock( 'core/paragraph', { content: 'First block content' } ),
		] );
		const blocks = diffRevisionContent( current, previous );

		// LCS matches one block ("Second block content" at prev[1] -> curr[0]).
		// The other block appears as removed + added (showing the reorder).
		// We intentionally don't pair identical blocks as "modified" since
		// there's no actual content change - just a position change.
		// (Pre-v8, LCS matched the other block. Both are equally-valid
		// choices for a pure swap.)
		expect( normalizeBlockTree( blocks ) ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'First block content',
					__revisionDiffStatus: { status: 'removed' },
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Second block content',
					__revisionDiffStatus: undefined,
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'First block content',
					__revisionDiffStatus: { status: 'added' },
				},
			},
		] );
	} );

	it( 'pairs blocks as modified when attrs differ but content is identical', () => {
		const previous = serialize( [
			createBlock( 'core/paragraph', { content: 'Same content' } ),
		] );
		const current = serialize( [
			createBlock( 'core/paragraph', {
				content: 'Same content',
				className: 'new-class',
			} ),
		] );
		const blocks = diffRevisionContent( current, previous );

		// Content is identical but attrs changed - should be marked as modified.
		expect( normalizeBlockTree( blocks ) ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Same content',
					className: 'new-class',
					__revisionDiffStatus: {
						status: 'modified',
						changedAttributes: {
							className: [
								{
									added: true,
									value: 'new-class',
								},
							],
						},
					},
				},
			},
		] );
	} );

	it( 'handles block move with a tiny change', () => {
		const previous = serialize( [
			createBlock( 'core/paragraph', { content: 'First block content' } ),
			createBlock( 'core/paragraph', {
				content: 'Second block content',
			} ),
		] );
		const current = serialize( [
			createBlock( 'core/paragraph', {
				content: 'Second block content modified',
			} ),
			createBlock( 'core/paragraph', { content: 'First block content' } ),
		] );
		const blocks = diffRevisionContent( current, previous );

		// The moved+modified block is correctly paired and shows inline diff.
		// The unchanged block remains unmarked.
		expect( normalizeBlockTree( blocks ) ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content:
						'Second block content<ins aria-describedby="revision-diff-added-desc" class="revision-diff-added"> modified</ins>',
					__revisionDiffStatus: {
						status: 'modified',
					},
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'First block content',
					__revisionDiffStatus: undefined,
				},
			},
		] );
	} );

	it( 'filters whitespace-only freeform pseudo-blocks before LCS', () => {
		/*
		 * Direct canary for the whitespace-pseudo-block filter in
		 * `diffRawBlocks`. The grammar parser emits
		 * `{ blockName: null, innerHTML: '\n\n' }` for the whitespace
		 * between block markers; under `diff` v6+'s LCS tie-breaker,
		 * those pseudo-blocks would otherwise be selected as the match
		 * anchor in [paragraph, whitespace, paragraph] swaps, leaving
		 * `pairSimilarBlocks` with two removed and two added paragraphs
		 * to mis-match by similarity. With the filter, the LCS picks a
		 * content block and the surrounding paragraphs pair cleanly.
		 */
		const previous = serialize( [
			createBlock( 'core/paragraph', { content: 'Alpha content' } ),
			createBlock( 'core/paragraph', { content: 'Beta content' } ),
		] );
		const current = serialize( [
			createBlock( 'core/paragraph', {
				content: 'Beta content modified',
			} ),
			createBlock( 'core/paragraph', { content: 'Alpha content' } ),
		] );
		const blocks = diffRevisionContent( current, previous );
		const normalized = normalizeBlockTree( blocks );

		const statuses = normalized.map(
			( b ) => b.attributes.__revisionDiffStatus?.status
		);
		// Exactly one modified pair and one unchanged anchor — not the
		// double-modified mis-pair that the unfiltered LCS would yield.
		expect( statuses.filter( ( s ) => s === 'modified' ) ).toHaveLength(
			1
		);
		expect( statuses.filter( ( s ) => s === undefined ) ).toHaveLength( 1 );

		const unchanged = normalized.find(
			( b ) => b.attributes.__revisionDiffStatus === undefined
		);
		expect( unchanged!.attributes.content ).toBe( 'Alpha content' );
	} );

	it( 'places paired modification at current-revision position when only unchanged blocks sit between', () => {
		/*
		 * Direct canary for the `crossesCurrentContent` "unchanged
		 * between removed and added" branch. The modified block crosses
		 * two unchanged paragraphs; the placement heuristic should
		 * anchor it at its current-revision position (index 0), not at
		 * the removed position (index 3) — otherwise the modified block
		 * would render after content that already comes before it in
		 * the current revision.
		 */
		const previous = serialize( [
			createBlock( 'core/paragraph', {
				content: 'Stays one anchor sentence',
			} ),
			createBlock( 'core/paragraph', {
				content: 'Stays two anchor sentence',
			} ),
			createBlock( 'core/paragraph', {
				content: 'Original tail content sentence',
			} ),
		] );
		const current = serialize( [
			createBlock( 'core/paragraph', {
				content: 'Original tail content sentence rewritten',
			} ),
			createBlock( 'core/paragraph', {
				content: 'Stays one anchor sentence',
			} ),
			createBlock( 'core/paragraph', {
				content: 'Stays two anchor sentence',
			} ),
		] );
		const blocks = diffRevisionContent( current, previous );

		expect( normalizeBlockTree( blocks ) ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content:
						'Original tail content sentence<ins aria-describedby="revision-diff-added-desc" class="revision-diff-added"> rewritten</ins>',
					__revisionDiffStatus: { status: 'modified' },
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Stays one anchor sentence',
					__revisionDiffStatus: undefined,
				},
			},
			{
				name: 'core/paragraph',
				attributes: {
					content: 'Stays two anchor sentence',
					__revisionDiffStatus: undefined,
				},
			},
		] );
	} );

	describe( 'inner blocks', () => {
		it( 'handles deeply nested inner blocks', () => {
			const previous = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/group', {}, [
						createBlock( 'core/paragraph', { content: 'Deep' } ),
					] ),
				] ),
			] );
			const current = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/group', {}, [
						createBlock( 'core/paragraph', { content: 'Deep' } ),
						createBlock( 'core/paragraph', { content: 'New' } ),
					] ),
				] ),
			] );
			const blocks = diffRevisionContent( current, previous );

			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/group',
					attributes: {
						__revisionDiffStatus: undefined,
					},
					innerBlocks: [
						{
							name: 'core/group',
							attributes: {
								__revisionDiffStatus: undefined,
							},
							innerBlocks: [
								{
									name: 'core/paragraph',
									attributes: {
										content: 'Deep',
										__revisionDiffStatus: undefined,
									},
								},
								{
									name: 'core/paragraph',
									attributes: {
										content: 'New',
										__revisionDiffStatus: {
											status: 'added',
										},
									},
								},
							],
						},
					],
				},
			] );
		} );

		it( 'does not mark inner blocks when container is added (parent styling is sufficient)', () => {
			const previous = '';
			const current = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', { content: 'A' } ),
					createBlock( 'core/paragraph', { content: 'B' } ),
				] ),
			] );
			const blocks = diffRevisionContent( current, previous );

			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/group',
					attributes: {
						__revisionDiffStatus: { status: 'added' },
					},
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: {
								content: 'A',
								__revisionDiffStatus: undefined,
							},
						},
						{
							name: 'core/paragraph',
							attributes: {
								content: 'B',
								__revisionDiffStatus: undefined,
							},
						},
					],
				},
			] );
		} );

		it( 'does not mark inner blocks when container is removed (parent styling is sufficient)', () => {
			const previous = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', { content: 'A' } ),
					createBlock( 'core/paragraph', { content: 'B' } ),
				] ),
			] );
			const current = '';
			const blocks = diffRevisionContent( current, previous );

			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/group',
					attributes: {
						__revisionDiffStatus: { status: 'removed' },
					},
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: {
								content: 'A',
								__revisionDiffStatus: undefined,
							},
						},
						{
							name: 'core/paragraph',
							attributes: {
								content: 'B',
								__revisionDiffStatus: undefined,
							},
						},
					],
				},
			] );
		} );

		it( 'uses LCS for inner blocks so only changed ones are marked', () => {
			const previous = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', { content: 'A' } ),
					createBlock( 'core/paragraph', { content: 'B' } ),
					createBlock( 'core/paragraph', { content: 'C' } ),
				] ),
			] );
			const current = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', { content: 'NEW' } ),
					createBlock( 'core/paragraph', { content: 'A' } ),
					createBlock( 'core/paragraph', { content: 'B' } ),
					createBlock( 'core/paragraph', { content: 'C' } ),
				] ),
			] );
			const blocks = diffRevisionContent( current, previous );

			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/group',
					attributes: {
						__revisionDiffStatus: undefined,
					},
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: {
								content: 'NEW',
								__revisionDiffStatus: { status: 'added' },
							},
						},
						{
							name: 'core/paragraph',
							attributes: {
								content: 'A',
								__revisionDiffStatus: undefined,
							},
						},
						{
							name: 'core/paragraph',
							attributes: {
								content: 'B',
								__revisionDiffStatus: undefined,
							},
						},
						{
							name: 'core/paragraph',
							attributes: {
								content: 'C',
								__revisionDiffStatus: undefined,
							},
						},
					],
				},
			] );
		} );

		it( 'handles changed inner block content as modified', () => {
			const previous = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', { content: 'Original' } ),
				] ),
			] );
			const current = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', { content: 'Modified' } ),
				] ),
			] );
			const blocks = diffRevisionContent( current, previous );

			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/group',
					attributes: {
						__revisionDiffStatus: undefined,
					},
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: {
								__revisionDiffStatus: {
									status: 'modified',
								},
							},
						},
					],
				},
			] );
		} );

		it( 'handles multiple inner block changes at once', () => {
			const previous = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', { content: 'A' } ),
					createBlock( 'core/paragraph', { content: 'B' } ),
					createBlock( 'core/paragraph', { content: 'C' } ),
				] ),
			] );
			const current = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', { content: 'A' } ),
					createBlock( 'core/paragraph', { content: 'D' } ),
				] ),
			] );
			const blocks = diffRevisionContent( current, previous );

			// Post-LCS pairing matches B with D (same block type, high HTML similarity).
			// Post-LCS pairing matches B with D. Modified block appears at
			// B's position (earlier than D), C removed after.
			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/group',
					attributes: {
						__revisionDiffStatus: undefined,
					},
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: {
								content: 'A',
								__revisionDiffStatus: undefined,
							},
						},
						{
							name: 'core/paragraph',
							attributes: {
								// B→D modification with inline diff
								content:
									'<del aria-describedby="revision-diff-removed-desc" class="revision-diff-removed">B</del><ins aria-describedby="revision-diff-added-desc" class="revision-diff-added">D</ins>',
								__revisionDiffStatus: {
									status: 'modified',
								},
							},
						},
						{
							name: 'core/paragraph',
							attributes: {
								content: 'C',
								__revisionDiffStatus: { status: 'removed' },
							},
						},
					],
				},
			] );
		} );

		it( 'handles multiple inner block changes at once (similar content)', () => {
			const previous = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', { content: 'A' } ),
					createBlock( 'core/paragraph', {
						content: 'The quick brown fox jumps over the lazy dog',
					} ),
					createBlock( 'core/paragraph', { content: 'C' } ),
				] ),
			] );
			const current = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', { content: 'A' } ),
					createBlock( 'core/paragraph', {
						content: 'The quick brown fox leaps over the lazy dog',
					} ),
				] ),
			] );
			const blocks = diffRevisionContent( current, previous );

			// Post-LCS pairing matches the fox sentences (high word overlap).
			// Modified block at fox's original position, C removed after.
			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/group',
					attributes: {
						__revisionDiffStatus: undefined,
					},
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: {
								content: 'A',
								__revisionDiffStatus: undefined,
							},
						},
						{
							name: 'core/paragraph',
							attributes: {
								// jumps→leaps modification with inline diff
								content:
									'The quick brown fox <del aria-describedby="revision-diff-removed-desc" class="revision-diff-removed">jumps</del><ins aria-describedby="revision-diff-added-desc" class="revision-diff-added">leaps</ins> over the lazy dog',
								__revisionDiffStatus: {
									status: 'modified',
								},
							},
						},
						{
							name: 'core/paragraph',
							attributes: {
								content: 'C',
								__revisionDiffStatus: { status: 'removed' },
							},
						},
					],
				},
			] );
		} );

		it( 'pairs paragraphs in order when section is condensed', () => {
			// Four paragraphs condensed into two. The first paragraph
			// should pair and appear first, not after the removed blocks.
			const previous = serialize( [
				createBlock( 'core/paragraph', {
					content:
						'The International Space Station is the largest structure ever built in space. Assembled over more than a decade from modules launched by the United States, Russia, Europe, Japan, and Canada, it spans the area of a football field and weighs nearly a million pounds. It orbits Earth every ninety minutes at an altitude of roughly 250 miles, traveling at 17,500 miles per hour.',
				} ),
				createBlock( 'core/paragraph', {
					content:
						'The station has been continuously occupied since November 2, 2000 — the longest unbroken human presence in space. More than 270 people from twenty-one countries have visited. Its laboratories have hosted thousands of experiments in biology, physics, materials science, and medicine. Research on the ISS has advanced our understanding of protein crystallization, combustion, fluid dynamics, and the long-term effects of microgravity on the human body.',
				} ),
				createBlock( 'core/paragraph', {
					content:
						'But the ISS is also a lesson in the costs of international cooperation. Originally estimated at $8 billion, the total cost has exceeded $150 billion, making it by far the most expensive single object ever constructed. Its scientific output, while significant, has been modest relative to that investment. Critics argue that the same money spent on robotic missions and ground-based research would have yielded far greater scientific returns.',
				} ),
				createBlock( 'core/paragraph', {
					content:
						"The station's supporters counter that its value lies beyond pure science. The ISS demonstrated that former Cold War adversaries could work together on a project of extraordinary complexity. It kept human spaceflight alive during a period when no alternative destination existed. And it served as a testbed for the technologies and operational experience needed for future deep-space missions — life support systems, spacewalk procedures, crew psychology, and the logistics of sustaining humans far from Earth.",
				} ),
			] );
			const current = serialize( [
				createBlock( 'core/paragraph', {
					content:
						'The International Space Station is the largest structure ever built in space. Assembled over more than a decade from modules launched by the United States, Russia, Europe, Japan, and Canada, it spans the area of a football field. It has been continuously occupied since November 2000.',
				} ),
				createBlock( 'core/paragraph', {
					content:
						'More than 270 people from twenty-one countries have visited. Its laboratories have hosted thousands of experiments. The total cost has exceeded $150 billion, making it the most expensive single object ever constructed.',
				} ),
			] );
			const blocks = diffRevisionContent( current, previous );
			const normalized = normalizeBlockTree( blocks );

			const statuses = normalized.map(
				( b ) =>
					b.attributes.__revisionDiffStatus?.status || 'unchanged'
			);

			// Pairings must not cross: if prev P1 pairs with curr P1,
			// then prev P2 can only pair with curr P2 (not curr P1).
			// Verify no crossing by checking modified blocks appear
			// in a consistent order.
			const modifiedIndices: number[] = [];
			const removedIndices: number[] = [];
			statuses.forEach( ( s, i ) => {
				if ( s === 'modified' ) {
					modifiedIndices.push( i );
				}
				if ( s === 'removed' ) {
					removedIndices.push( i );
				}
			} );

			// Prev P1 pairs with Curr P1 (high overlap — same opening,
			// condensed ending). Prev P2-P4 are too different from
			// Curr P2 to pair (score below 0.5 threshold), so they
			// appear as separate removed + added blocks.
			expect( statuses ).toEqual( [
				'modified',
				'removed',
				'removed',
				'removed',
				'added',
			] );
		} );

		it( 'does not pair blocks with completely different content', () => {
			const previous = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', {
						content: 'First paragraph stays the same',
					} ),
					createBlock( 'core/paragraph', {
						content:
							'The quick brown fox jumps over the lazy dog near the riverbank',
					} ),
					createBlock( 'core/paragraph', {
						content: 'Third paragraph also removed from this post',
					} ),
				] ),
			] );
			const current = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', {
						content: 'First paragraph stays the same',
					} ),
					createBlock( 'core/paragraph', {
						content:
							'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod',
					} ),
				] ),
			] );
			const blocks = diffRevisionContent( current, previous );

			// With word-based similarity, completely different sentences are NOT paired.
			// They appear as separate removed + added blocks.
			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/group',
					attributes: {
						__revisionDiffStatus: undefined,
					},
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: {
								content: 'First paragraph stays the same',
								__revisionDiffStatus: undefined,
							},
						},
						{
							name: 'core/paragraph',
							attributes: {
								content:
									'The quick brown fox jumps over the lazy dog near the riverbank',
								__revisionDiffStatus: { status: 'removed' },
							},
						},
						{
							name: 'core/paragraph',
							attributes: {
								content:
									'Third paragraph also removed from this post',
								__revisionDiffStatus: { status: 'removed' },
							},
						},
						{
							name: 'core/paragraph',
							attributes: {
								content:
									'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod',
								__revisionDiffStatus: { status: 'added' },
							},
						},
					],
				},
			] );
		} );
	} );

	describe( 'rich text formatting', () => {
		it( 'detects unchanged paragraph with bold formatting', () => {
			const content = serialize( [
				createBlock( 'core/paragraph', {
					content: 'Hello <strong>world</strong>',
				} ),
			] );
			const blocks = diffRevisionContent( content, content );

			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						content: 'Hello <strong>world</strong>',
						__revisionDiffStatus: undefined,
					},
				},
			] );
		} );

		it( 'detects added bold formatting as modification', () => {
			const previous = serialize( [
				createBlock( 'core/paragraph', { content: 'Hello world' } ),
			] );
			const current = serialize( [
				createBlock( 'core/paragraph', {
					content: 'Hello <strong>world</strong>',
				} ),
			] );
			const blocks = diffRevisionContent( current, previous );

			// Format-only change: only "world" is marked (where bold was added).
			// "Hello " is not marked since its formatting didn't change.
			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						content:
							'Hello <strong><mark aria-describedby="revision-diff-format-added-desc" class="revision-diff-format-added">world</mark></strong>',
						__revisionDiffStatus: {
							status: 'modified',
						},
					},
				},
			] );
		} );

		it( 'detects changed text within bold formatting as modification', () => {
			const previous = serialize( [
				createBlock( 'core/paragraph', {
					content: 'Hello <strong>world</strong>',
				} ),
			] );
			const current = serialize( [
				createBlock( 'core/paragraph', {
					content: 'Hello <strong>everyone</strong>',
				} ),
			] );
			const blocks = diffRevisionContent( current, previous );

			// Word-level diff: "world" changed to "everyone" within bold formatting.
			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						content:
							'Hello <strong><del aria-describedby="revision-diff-removed-desc" class="revision-diff-removed">world</del><ins aria-describedby="revision-diff-added-desc" class="revision-diff-added">everyone</ins></strong>',
						__revisionDiffStatus: {
							status: 'modified',
						},
					},
				},
			] );
		} );

		it( 'detects unchanged paragraph with link', () => {
			const content = serialize( [
				createBlock( 'core/paragraph', {
					content:
						'Visit <a href="https://example.com">our site</a> today',
				} ),
			] );
			const blocks = diffRevisionContent( content, content );

			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						content:
							'Visit <a href="https://example.com">our site</a> today',
						__revisionDiffStatus: undefined,
					},
				},
			] );
		} );

		it( 'detects changed link URL as modification', () => {
			const previous = serialize( [
				createBlock( 'core/paragraph', {
					content:
						'Visit <a href="https://old-site.com">our site</a> today',
				} ),
			] );
			const current = serialize( [
				createBlock( 'core/paragraph', {
					content:
						'Visit <a href="https://new-site.com">our site</a> today',
				} ),
			] );
			const blocks = diffRevisionContent( current, previous );

			// Format-only change: only the link text is marked (where URL changed).
			// "Visit " and " today" are not marked.
			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						content:
							'Visit <a href="https://new-site.com"><mark aria-describedby="revision-diff-format-changed-desc" class="revision-diff-format-changed">our site</mark></a> today',
						__revisionDiffStatus: {
							status: 'modified',
						},
					},
				},
			] );
		} );

		it( 'merges adjacent changed words into single del/ins pairs', () => {
			const previous = serialize( [
				createBlock( 'core/paragraph', {
					content: 'one two three',
				} ),
			] );
			const current = serialize( [
				createBlock( 'core/paragraph', {
					content: 'alpha beta gamma',
				} ),
			] );
			const blocks = diffRevisionContent( current, previous );

			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						content:
							'<del aria-describedby="revision-diff-removed-desc" class="revision-diff-removed">one two three</del><ins aria-describedby="revision-diff-added-desc" class="revision-diff-added">alpha beta gamma</ins>',
						__revisionDiffStatus: {
							status: 'modified',
						},
					},
				},
			] );
		} );

		it( 'detects changed link text as modification', () => {
			const previous = serialize( [
				createBlock( 'core/paragraph', {
					content:
						'Visit <a href="https://example.com">our site</a> today',
				} ),
			] );
			const current = serialize( [
				createBlock( 'core/paragraph', {
					content:
						'Visit <a href="https://example.com">the website</a> today',
				} ),
			] );
			const blocks = diffRevisionContent( current, previous );

			// Word-level diff: "our site" changed to "the website" within link.
			// Adjacent changed words are merged into a single del/ins pair.
			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						content:
							'Visit <a href="https://example.com"><del aria-describedby="revision-diff-removed-desc" class="revision-diff-removed">our site</del><ins aria-describedby="revision-diff-added-desc" class="revision-diff-added">the website</ins></a> today',
						__revisionDiffStatus: {
							status: 'modified',
						},
					},
				},
			] );
		} );

		it( 'detects unchanged paragraph with mixed formatting', () => {
			const content = serialize( [
				createBlock( 'core/paragraph', {
					content:
						'This has <strong>bold</strong>, <em>italic</em>, and <a href="https://example.com">links</a>',
				} ),
			] );
			const blocks = diffRevisionContent( content, content );

			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						content:
							'This has <strong>bold</strong>, <em>italic</em>, and <a href="https://example.com">links</a>',
						__revisionDiffStatus: undefined,
					},
				},
			] );
		} );

		it( 'detects removed formatting as modification', () => {
			const previous = serialize( [
				createBlock( 'core/paragraph', {
					content: '<strong>Bold</strong> and <em>italic</em> text',
				} ),
			] );
			const current = serialize( [
				createBlock( 'core/paragraph', {
					content: 'Bold and italic text',
				} ),
			] );
			const blocks = diffRevisionContent( current, previous );

			// Format-only change: only "Bold" and "italic" are marked (where formatting was removed).
			// " and " and " text" are not marked since they never had formatting.
			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						content:
							'<mark aria-describedby="revision-diff-format-removed-desc" class="revision-diff-format-removed">Bold</mark> and <mark aria-describedby="revision-diff-format-removed-desc" class="revision-diff-format-removed">italic</mark> text',
						__revisionDiffStatus: {
							status: 'modified',
						},
					},
				},
			] );
		} );

		it( 'detects bold replaced by italic as modification', () => {
			const previous = serialize( [
				createBlock( 'core/paragraph', {
					content: 'Hello <strong>world</strong>',
				} ),
			] );
			const current = serialize( [
				createBlock( 'core/paragraph', {
					content: 'Hello <em>world</em>',
				} ),
			] );
			const blocks = diffRevisionContent( current, previous );

			// Mixed change: bold removed AND italic added = "changed" type (yellow outline).
			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						content:
							'Hello <em><mark aria-describedby="revision-diff-format-changed-desc" class="revision-diff-format-changed">world</mark></em>',
						__revisionDiffStatus: {
							status: 'modified',
						},
					},
				},
			] );
		} );

		it( 'detects unchanged paragraph with inline code', () => {
			const content = serialize( [
				createBlock( 'core/paragraph', {
					content: 'Use the <code>console.log()</code> function',
				} ),
			] );
			const blocks = diffRevisionContent( content, content );

			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						content: 'Use the <code>console.log()</code> function',
						__revisionDiffStatus: undefined,
					},
				},
			] );
		} );

		it( 'detects text change outside formatting as modification', () => {
			const previous = serialize( [
				createBlock( 'core/paragraph', {
					content: 'Hello <strong>world</strong>!',
				} ),
			] );
			const current = serialize( [
				createBlock( 'core/paragraph', {
					content: 'Goodbye <strong>world</strong>!',
				} ),
			] );
			const blocks = diffRevisionContent( current, previous );

			// Word-level diff: "Hello" changed to "Goodbye" outside the bold formatting.
			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/paragraph',
					attributes: {
						content:
							'<del aria-describedby="revision-diff-removed-desc" class="revision-diff-removed">Hello</del><ins aria-describedby="revision-diff-added-desc" class="revision-diff-added">Goodbye</ins> <strong>world</strong>!',
						__revisionDiffStatus: {
							status: 'modified',
						},
					},
				},
			] );
		} );

		it( 'applies rich text diff to nested block content', () => {
			const previous = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', {
						content: 'Hello <strong>world</strong>',
					} ),
				] ),
			] );
			const current = serialize( [
				createBlock( 'core/group', {}, [
					createBlock( 'core/paragraph', {
						content: 'Goodbye <strong>everyone</strong>',
					} ),
				] ),
			] );
			const blocks = diffRevisionContent( current, previous );

			// Word-level diff applied to nested paragraph content.
			expect( normalizeBlockTree( blocks ) ).toMatchObject( [
				{
					name: 'core/group',
					attributes: {
						__revisionDiffStatus: undefined,
					},
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: {
								content:
									'<del aria-describedby="revision-diff-removed-desc" class="revision-diff-removed">Hello <strong>world</strong></del><ins aria-describedby="revision-diff-added-desc" class="revision-diff-added">Goodbye <strong>everyone</strong></ins>',
								__revisionDiffStatus: {
									status: 'modified',
								},
							},
						},
					],
				},
			] );
		} );
	} );
} );

describe( 'diffRevisionHTML', () => {
	beforeAll( () => {
		registerDiffFormatTypes();
	} );

	afterAll( () => {
		unregisterDiffFormatTypes();
	} );

	it( 'marks the whole value as added when there is no previous value', () => {
		expect( diffRevisionHTML( 'Hello world', '' ).toHTMLString() ).toBe(
			'<ins aria-describedby="revision-diff-added-desc" class="revision-diff-added">Hello world</ins>'
		);
	} );

	it( 'leaves an unchanged value unmarked', () => {
		expect(
			diffRevisionHTML( 'Hello world', 'Hello world' ).toHTMLString()
		).toBe( 'Hello world' );
	} );

	it( 'marks changed words', () => {
		expect(
			diffRevisionHTML( 'Hello everyone', 'Hello world' ).toHTMLString()
		).toBe(
			'Hello <del aria-describedby="revision-diff-removed-desc" class="revision-diff-removed">world</del><ins aria-describedby="revision-diff-added-desc" class="revision-diff-added">everyone</ins>'
		);
	} );
} );
