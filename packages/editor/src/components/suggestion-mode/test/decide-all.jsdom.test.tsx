/**
 * Accepting or rejecting every suggestion at once: one store update, a fixed
 * order, groups decided whole, and nothing left out without a reason.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import {
	createRegistry,
	createReduxStore,
	RegistryProvider,
} from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as noticesStore } from '@wordpress/notices';
import {
	createBlock,
	getBlockTypes,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import {
	RichTextData,
	registerFormatType,
	unregisterFormatType,
} from '@wordpress/rich-text';
import apiFetch from '@wordpress/api-fetch';
import {
	registerSuggestionFormat,
	unregisterSuggestionFormats,
} from '../../inline-suggestions';
import { createDecisionBatch } from '../decision-batch';
import { isRemovedByDecision } from '../removed-by-decision';
import { NOTES_PER_REQUEST, saveNotes } from '../save-notes';
import { useSuggestionsProvider } from '../provider';

vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

vi.mock( '@wordpress/api-fetch', () => ( { default: vi.fn() } ) );
const mockedFetch = vi.mocked( apiFetch ) as any;

const PARAGRAPH = 'core/test-batch-paragraph';
const BOLD = 'test/batch-bold';

const mark = ( kind: 'add' | 'del' | 'format', id: number, inner: string ) =>
	`<mark data-suggestion-id="${ id }" data-suggestion-type="${ kind }" data-author="${ id }" class="wp-suggestion-${ kind }">${ inner }</mark>`;

const inline = ( suggestionType: string, extra = {} ) => ( {
	type: 'inline-suggestion',
	attribute: 'content',
	suggestionType,
	...extra,
} );

const note = ( id: number, ...operations: any[] ): any => ( {
	id,
	author: id,
	author_name: `Author ${ id }`,
	parent: 0,
	post: 1,
	type: 'note',
	status: 'hold',
	meta: {
		_wp_suggestion: JSON.stringify( {
			schemaVersion: 2,
			blockName: PARAGRAPH,
			baseRevision: null,
			operations,
		} ),
	},
} );

type BlockSpec = { html: string; metadata?: Record< string, any > };

function setup(
	specs: BlockSpec[],
	notes: any[],
	refuse: number[] = [],
	onWrite: ( registry: any ) => void = () => {},
	beforeRender: ( registry: any ) => void = () => {}
) {
	const saved: any[] = [];
	const coreUpdates = vi.fn();
	const write = ( record: any ) => {
		if (
			refuse.includes( record.id ) &&
			record.meta?._wp_suggestion_status !== 'pending'
		) {
			throw new Error( 'The server said no.' );
		}
		saved.push( record );
		onWrite( registry );
		return { id: record.id };
	};
	mockedFetch.mockReset();
	mockedFetch.mockImplementation( async ( { path, data }: any ) => {
		expect( path ).toBe( '/batch/v1' );
		return {
			responses: data.requests.map( ( request: any ) => {
				try {
					const id = Number( request.path.split( '/' ).at( -1 ) );
					return {
						status: 200,
						body: write( { id, ...request.body } ),
					};
				} catch ( error ) {
					return { status: 500, body: error };
				}
			} ),
		};
	} );
	const registry = createRegistry();
	registry.register( noticesStore );
	registry.register( blockEditorStore );
	registry.register(
		createReduxStore( 'core', {
			reducer: ( state = {}, { type }: any ) => {
				if ( type === 'SAVED' || type === 'RECEIVED' ) {
					coreUpdates();
				}
				return state;
			},
			actions: {
				saveEntityRecord:
					( kind: string, name: string, record: any ) =>
					async ( { dispatch }: any ) => {
						const result = write( record );
						dispatch( { type: 'SAVED' } );
						return result;
					},
				receiveEntityRecords: () => ( { type: 'RECEIVED' } ),
			},
			selectors: {
				getEditedEntityRecord: () => null,
				getEntityRecord: (
					state: any,
					kind: string,
					name: string,
					id: any
				) => notes.find( ( entry ) => entry.id === Number( id ) ),
				getEntityRecords: () => notes,
				getCurrentUser: () => null,
			},
		} )
	);
	registry.register(
		createReduxStore( 'core/interface', {
			reducer: ( state = {} ) => state,
			actions: { enableComplementaryArea: () => ( { type: 'NOOP' } ) },
			selectors: { getActiveComplementaryArea: () => null },
		} )
	);
	const blocks = specs.map( ( { html, metadata } ) =>
		createBlock( PARAGRAPH, {
			content: RichTextData.fromHTMLString( html ),
			level: 2,
			...( metadata && { metadata } ),
		} )
	);
	registry.dispatch( blockEditorStore ).resetBlocks( blocks );
	const threads = notes.map( ( entry ) => ( {
		...entry,
		blockClientId:
			blocks.find( ( { attributes }: any ) =>
				attributes.metadata?.noteId?.includes( entry.id )
			)?.clientId ?? null,
	} ) );
	beforeRender( registry );
	let provider: ReturnType< typeof useSuggestionsProvider >;
	function Capture() {
		provider = useSuggestionsProvider();
		return null;
	}
	render(
		<RegistryProvider value={ registry }>
			<Capture />
		</RegistryProvider>
	);
	const updates = vi.fn();
	let last = registry.select( blockEditorStore ).getBlocks();
	registry.subscribe( () => {
		const current = registry.select( blockEditorStore ).getBlocks();
		if ( current !== last ) {
			last = current;
			updates();
		}
	} );
	const decide = async (
		decision: 'applied' | 'rejected',
		list: any[] = threads
	) => {
		let result: any;
		await act( async () => {
			result = await provider.decideAll( decision, list );
		} );
		return result;
	};
	const html = () =>
		registry
			.select( blockEditorStore )
			.getBlocks()
			.map( ( block: any ) => block.attributes.content.toHTMLString() );
	const press = async ( decision: 'applied' | 'rejected', id: number ) => {
		const thread = threads.find( ( entry ) => entry.id === id );
		await act( async () => {
			await provider[
				decision === 'applied' ? 'applySuggestion' : 'rejectSuggestion'
			]( {
				commentId: id,
				clientId: thread.blockClientId ?? undefined,
				payload: JSON.parse( thread.meta._wp_suggestion ),
			} );
		} );
		return registry
			.select( noticesStore )
			.getNotices()
			.map( ( { content }: any ) => content );
	};
	return {
		registry,
		saved,
		threads,
		updates,
		coreUpdates,
		decide,
		press,
		html,
	};
}

const copyNote = (
	id: number,
	fields: Record< string, any > = {},
	operation: any = inline( 'add' ),
	copyOf: unknown = 'c1'
) => {
	const record = note( id, operation );
	return {
		...record,
		author: 0,
		author_name: 'Imported',
		...fields,
		meta: {
			_wp_suggestion: JSON.stringify( {
				...JSON.parse( record.meta._wp_suggestion ),
				copyOf,
			} ),
		},
	};
};

const statusOf = ( saved: any[], id: number ) =>
	saved.filter( ( record ) => record.id === id ).at( -1 )?.meta
		._wp_suggestion_status;

// One author adds, another bolds inside it, a third deletes inside both.
const NESTED: BlockSpec = {
	html: `Intro.${ mark(
		'add',
		1,
		` Bright ${ mark(
			'format',
			2,
			`<strong>red </strong>${ mark(
				'del',
				3,
				'<strong>apples</strong>'
			) }`
		) }${ mark( 'del', 3, ' fell' ) }.`
	) }`,
	metadata: { noteId: [ 1, 2, 3 ] },
};
const NESTED_NOTES = [
	note( 1, inline( 'add' ) ),
	note(
		2,
		inline( 'format', {
			beforeHTML: 'red apples',
			afterHTML: '<strong>red apples</strong>',
		} )
	),
	note( 3, inline( 'del' ) ),
];

const GROUP: BlockSpec[] = [
	{
		html: 'One',
		metadata: {
			noteId: [ 11 ],
			suggestion: {
				type: 'pending-remove',
				commentId: 11,
				groupId: 'g',
			},
		},
	},
	{
		html: 'Two',
		metadata: {
			noteId: [ 12 ],
			suggestion: {
				type: 'pending-insert',
				commentId: 12,
				groupId: 'g',
			},
		},
	},
];
const GROUP_NOTES = [
	note( 11, { type: 'block-remove', groupId: 'g' } ),
	note( 12, { type: 'block-insert-after', groupId: 'g' } ),
];

describe( 'decideAll', () => {
	beforeAll( () => {
		registerSuggestionFormat();
		registerFormatType( BOLD, {
			title: 'Bold',
			tagName: 'strong',
			className: null,
			edit: () => null,
		} as any );
		registerBlockType( PARAGRAPH, {
			apiVersion: 3,
			attributes: {
				content: { type: 'rich-text' },
				level: { type: 'number' },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Batch Paragraph',
		} as any );
	} );

	afterAll( () => {
		unregisterSuggestionFormats();
		unregisterFormatType( BOLD );
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	it.each( [
		[ 'applied', 'Intro. Bright <strong>red </strong>.' ],
		[ 'rejected', 'Intro.' ],
	] as const )(
		'decides nested suggestions as %s in one update, whatever order they are listed in',
		async ( decision, expected ) => {
			for ( const order of [
				[ 0, 1, 2 ],
				[ 2, 0, 1 ],
				[ 1, 2, 0 ],
			] ) {
				const { decide, threads, html, saved, updates } = setup(
					[ NESTED ],
					NESTED_NOTES
				);
				const result = await decide(
					decision,
					order.map( ( index ) => threads[ index ] )
				);
				expect( html() ).toEqual( [ expected ] );
				expect( result ).toEqual( { decided: 3, skipped: [] } );
				expect( updates ).toHaveBeenCalledTimes( 1 );
				for ( const id of [ 1, 2, 3 ] ) {
					expect( statusOf( saved, id ) ).toBe(
						`${ decision }-unsaved`
					);
				}
			}
		}
	);

	it.each( [
		[ 'applied', [ 'Two' ] ],
		[ 'rejected', [ 'One' ] ],
	] as const )(
		'decides each half of a group once when %s',
		async ( decision, expected ) => {
			const { decide, html, saved } = setup( GROUP, GROUP_NOTES );
			const result = await decide( decision );
			expect( html() ).toEqual( expected );
			expect( result.decided ).toBe( 2 );
			expect( saved.map( ( { id } ) => id ).sort() ).toEqual( [
				11, 12,
			] );
		}
	);

	it( 'leaves a whole group open when one half cannot be saved', async () => {
		const { decide, html, saved } = setup( GROUP, GROUP_NOTES, [ 12 ] );
		const result = await decide( 'applied' );
		expect( html() ).toEqual( [ 'One', 'Two' ] );
		expect( result.decided ).toBe( 0 );
		expect( result.skipped ).toHaveLength( 2 );
		expect( statusOf( saved, 11 ) ).toBe( 'pending' );
	} );

	it( 'skips a conflict and a lost suggestion with a reason, and decides the rest', async () => {
		const { decide, html, saved, registry } = setup(
			[
				{
					html: `Keep ${ mark( 'del', 21, 'this' ) }`,
					metadata: { noteId: [ 21, 23 ] },
				},
				{
					html: 'Heading',
					metadata: {
						noteId: [ 22 ],
						suggestion: {
							type: 'pending-attributes',
							commentId: 22,
							after: { level: 3 },
						},
					},
				},
			],
			[
				note( 21, inline( 'del' ) ),
				note( 22, {
					type: 'attribute-set',
					attribute: 'level',
					before: 2,
					after: 3,
				} ),
				note( 23, inline( 'add' ) ),
			]
		);
		// Someone changed the level after the suggestion was made.
		const [ , second ] = registry.select( blockEditorStore ).getBlocks();
		registry
			.dispatch( blockEditorStore )
			.updateBlockAttributes( second.clientId, { level: 4 } );
		const result = await decide( 'applied' );
		expect( html()[ 0 ] ).toBe( 'Keep ' );
		expect( result.decided ).toBe( 1 );
		expect(
			result.skipped.map( ( { thread, reason }: any ) => [
				thread.id,
				reason,
			] )
		).toEqual( [
			[ 22, 'The block has changed since the suggestion was made.' ],
			[ 23, 'This suggestion is no longer in the post.' ],
		] );
		expect( saved.map( ( { id } ) => id ) ).toEqual( [ 21 ] );
		expect( registry.select( noticesStore ).getNotices() ).toEqual( [] );
	} );

	it( 'closes a lost suggestion when everything is rejected', async () => {
		const { decide, saved } = setup(
			[ { html: 'Plain', metadata: { noteId: [ 31 ] } } ],
			[ note( 31, inline( 'add' ) ) ]
		);
		expect( await decide( 'rejected' ) ).toEqual( {
			decided: 1,
			skipped: [],
		} );
		expect( statusOf( saved, 31 ) ).toBe( 'rejected-unsaved' );
	} );

	const LEVEL_OP = {
		type: 'attribute-set',
		attribute: 'level',
		before: 2,
		after: 3,
	};
	const proposing = ( id: number, type: string, groupId?: string ) => ( {
		html: `Block ${ id }`,
		metadata: {
			noteId: [ id ],
			suggestion: {
				type,
				commentId: id,
				...( groupId && { groupId } ),
				...( type === 'pending-attributes' && {
					after: { level: 3 },
				} ),
			},
		},
	} );

	it( 'leaves what someone edits while the statuses are written as it is, with its group', async () => {
		let isEdited = false;
		const { decide, saved, registry } = setup(
			[
				proposing( 11, 'pending-remove', 'g' ),
				proposing( 12, 'pending-attributes', 'g' ),
				proposing( 13, 'pending-attributes' ),
			],
			[
				note( 11, { type: 'block-remove', groupId: 'g' } ),
				note( 12, { ...LEVEL_OP, groupId: 'g' } ),
				note( 13, LEVEL_OP ),
			],
			[],
			( { select, dispatch } ) => {
				if ( ! isEdited ) {
					isEdited = true;
					dispatch( blockEditorStore ).updateBlockAttributes(
						select( blockEditorStore ).getBlocks()[ 1 ].clientId,
						{ level: 5 }
					);
				}
			}
		);
		const result = await decide( 'applied' );
		expect(
			registry
				.select( blockEditorStore )
				.getBlocks()
				.map( ( { attributes }: any ) => attributes.level )
		).toEqual( [ 2, 5, 3 ] );
		expect( result.decided ).toBe( 1 );
		expect(
			result.skipped.map( ( { thread, reason }: any ) => [
				thread.id,
				reason,
			] )
		).toEqual( [
			[ 11, 'The block has changed since the suggestion was made.' ],
			[ 12, 'The block has changed since the suggestion was made.' ],
		] );
		expect( [ 11, 12, 13 ].map( ( id ) => statusOf( saved, id ) ) ).toEqual(
			[ 'pending', 'pending', 'applied-unsaved' ]
		);
	} );

	it( 'accepts two proposals for one attribute, the newer one last', async () => {
		const block = proposing( 1, 'pending-attributes' );
		const { decide, registry } = setup(
			[
				{
					...block,
					metadata: {
						noteId: [ 1, 2 ],
						suggestion: {
							...block.metadata.suggestion,
							nested: [
								{
									type: 'pending-attributes',
									commentId: 2,
									after: { level: 4 },
								},
							],
						},
					},
				},
			],
			[ note( 1, LEVEL_OP ), note( 2, { ...LEVEL_OP, after: 4 } ) ]
		);
		expect( ( await decide( 'applied' ) ).decided ).toBe( 2 );
		expect(
			registry.select( blockEditorStore ).getBlocks()[ 0 ].attributes
				.level
		).toBe( 4 );
	} );

	/*
	 * Each update of the store renders the list of notes, so there must be
	 * far fewer of them than suggestions.
	 */
	it( 'does not read every block again after each change', async () => {
		const COUNT = 40;
		const ids = Array.from( { length: COUNT }, ( _, index ) => index + 1 );
		const { registry, decide, html } = setup(
			ids.map( ( id ) => ( {
				html: `Text${ mark( 'add', id, '!' ) }`,
				metadata: { noteId: [ id ] },
			} ) ),
			ids.map( ( id ) => note( id, inline( 'add' ) ) )
		);
		const selectors: any = registry.select( blockEditorStore );
		const read = selectors.getBlockAttributes;
		const reads = vi.fn();
		selectors.getBlockAttributes = ( ...args: any[] ) => {
			reads();
			return read( ...args );
		};
		await decide( 'applied' );
		expect( html() ).toEqual( ids.map( () => 'Text!' ) );
		expect( reads.mock.calls.length ).toBeLessThan( COUNT * 10 );
	} );

	it( 'does not update the stores or send a request per suggestion', async () => {
		const run = async (
			size: number,
			decision: 'applied' | 'rejected'
		) => {
			const ids = Array.from( { length: size }, ( _, i ) => i + 1 );
			const { decide, updates, coreUpdates, saved } = setup(
				ids.map( ( id ) => ( {
					html: `Text ${ mark( id % 2 ? 'add' : 'del', id, 'word' ) }`,
					metadata: { noteId: [ id ] },
				} ) ),
				ids.map( ( id ) =>
					note( id, inline( id % 2 ? 'add' : 'del' ) )
				)
			);
			expect( await decide( decision ) ).toEqual( {
				decided: size,
				skipped: [],
			} );
			expect( saved ).toHaveLength( size );
			return {
				updates: updates.mock.calls.length,
				coreUpdates: coreUpdates.mock.calls.length,
				requests: mockedFetch.mock.calls.length,
			};
		};
		for ( const decision of [ 'applied', 'rejected' ] as const ) {
			expect( await run( 50, decision ) ).toEqual( {
				updates: 1,
				coreUpdates: 2,
				requests: 2,
			} );
			expect( await run( 500, decision ) ).toEqual( {
				updates: 1,
				// The last note is saved on its own, the rest load by the hundred.
				coreUpdates: 6,
				requests: 500 / NOTES_PER_REQUEST,
			} );
		}
	} );

	it( 'puts a group back as it was when one half breaks halfway', async () => {
		const { registry, decide, html, saved } = setup(
			[
				...GROUP,
				{ html: mark( 'add', 1, 'New' ), metadata: { noteId: [ 1 ] } },
			],
			[ ...GROUP_NOTES, note( 1, inline( 'add' ) ) ],
			[],
			undefined,
			( { select, dispatch } ) => {
				const actions = dispatch( blockEditorStore );
				const update = actions.updateBlockAttributes;
				const second = select( blockEditorStore ).getBlocks()[ 1 ];
				actions.updateBlockAttributes = (
					clientId: string,
					...args: any[]
				) => {
					if ( clientId === second.clientId ) {
						throw new Error( 'Broken.' );
					}
					return update( clientId, ...args );
				};
			}
		);
		const before = registry.select( blockEditorStore ).getBlocks();
		const result = await decide( 'applied' );
		expect( html() ).toEqual( [ 'One', 'Two', 'New' ] );
		const after = registry.select( blockEditorStore ).getBlocks();
		expect( after.slice( 0, 2 ) ).toEqual( before.slice( 0, 2 ) );
		expect( result.decided ).toBe( 1 );
		expect( result.skipped.map( ( { reason }: any ) => reason ) ).toEqual( [
			'Broken.',
			'Broken.',
		] );
		expect( statusOf( saved, 11 ) ).toBe( 'pending' );
		expect( statusOf( saved, 12 ) ).toBe( 'pending' );
		expect( statusOf( saved, 1 ) ).toBe( 'applied-unsaved' );
	} );

	it( 'leaves what a decision took with it undecided and marks it until undo', async () => {
		const nested = setup( [ NESTED ], NESTED_NOTES );
		const removedIds = ( { registry, threads }: typeof nested ) =>
			threads
				.filter( ( thread ) =>
					isRemovedByDecision(
						registry,
						registry.select( blockEditorStore ),
						thread
					)
				)
				.map( ( { id } ) => id );
		const blocks = nested.registry.select( blockEditorStore ).getBlocks();
		expect( removedIds( nested ) ).toEqual( [] );
		await nested.press( 'rejected', 1 );
		expect( nested.html() ).toEqual( [ 'Intro.' ] );
		expect( removedIds( nested ) ).toEqual( [ 2, 3 ] );
		expect( nested.saved.map( ( { id } ) => id ) ).toEqual( [ 1 ] );

		// Undo hands the earlier blocks back.
		await act( async () => {
			nested.registry
				.dispatch( blockEditorStore )
				.resetBlocks( blocks as any );
		} );
		expect( removedIds( nested ) ).toEqual( [] );

		// The same when a batch does it, here for a copy of each.
		const group = setup(
			[
				{ ...GROUP[ 0 ], html: `One${ mark( 'add', 5, '!' ) }` },
				GROUP[ 1 ],
			],
			[ ...GROUP_NOTES, note( 5, inline( 'add' ) ) ]
		);
		await group.press( 'applied', 12 );
		expect( group.html() ).toEqual( [ 'Two' ] );
		expect( removedIds( group ) ).toEqual( [ 5 ] );
	} );

	describe( 'copies of one change', () => {
		const copyBlock = (
			id: number,
			text = `Copy ${ id }`
		): BlockSpec => ( {
			html: `${ text }${ mark( 'add', id, '!' ) }`,
			metadata: { noteId: [ id ] },
		} );

		it.each( [
			[ 'applied', [ 'Copy 1!', 'Copy 2!' ], 'Suggestion accepted.' ],
			[ 'rejected', [ 'Copy 1', 'Copy 2' ], 'Suggestion rejected.' ],
		] as const )(
			'are %s together, in one update',
			async ( decision, expected, message ) => {
				const { press, html, saved, updates } = setup(
					[ copyBlock( 1 ), copyBlock( 2 ) ],
					[ copyNote( 1 ), copyNote( 2 ) ]
				);
				expect( await press( decision, 2 ) ).toEqual( [ message ] );
				expect( html() ).toEqual( expected );
				expect( updates ).toHaveBeenCalledTimes( 1 );
				for ( const id of [ 1, 2 ] ) {
					expect( statusOf( saved, id ) ).toBe(
						`${ decision }-unsaved`
					);
				}
			}
		);

		it( 'are decided without a copy that is gone, alone and with the rest', async () => {
			const specs = [
				{ html: 'Changed' },
				copyBlock( 2 ),
				copyBlock( 3 ),
			];
			const notes = [ copyNote( 1 ), copyNote( 2 ), copyNote( 3 ) ];
			const one = setup( specs, notes );
			expect( await one.press( 'applied', 2 ) ).toEqual( [
				'Suggestion accepted.',
			] );
			expect( one.html() ).toEqual( [ 'Changed', 'Copy 2!', 'Copy 3!' ] );
			expect( statusOf( one.saved, 1 ) ).toBeUndefined();
			const all = setup( specs, notes );
			const result = await all.decide( 'applied' );
			expect( all.html() ).toEqual( [ 'Changed', 'Copy 2!', 'Copy 3!' ] );
			expect( result.decided ).toBe( 2 );
		} );

		it.each( [
			[ 'another author', copyNote( 2, { author: 7 } ) ],
			[ 'another author name', copyNote( 2, { author_name: 'Other' } ) ],
			[ 'another post', copyNote( 2, { post: 2 } ) ],
			[ 'another token', copyNote( 2, {}, inline( 'add' ), 'c2' ) ],
			[ 'an invalid token', copyNote( 2, {}, inline( 'add' ), {} ) ],
			[ 'a decided note', copyNote( 2, { status: 'approve' } ) ],
		] )( 'do not include %s', async ( name, other ) => {
			const { press, html, saved } = setup(
				[ copyBlock( 1 ), copyBlock( 2 ) ],
				[ copyNote( 1 ), other ]
			);
			await press( 'applied', 1 );
			expect( html()[ 0 ] ).toBe( 'Copy 1!' );
			expect( html()[ 1 ] ).toContain( '<mark' );
			expect( saved.map( ( { id } ) => id ) ).toEqual( [ 1 ] );
		} );

		it( 'leave the split they are nested in open', async () => {
			const split = GROUP.map( ( { metadata }, index ) => ( {
				html: `Copy${ mark( 'add', index + 1, '!' ) }`,
				metadata: {
					...metadata,
					noteId: [ ...metadata!.noteId, index + 1 ],
				},
			} ) );
			const { press, html, saved, registry } = setup( split, [
				copyNote( 1 ),
				copyNote( 2 ),
				...GROUP_NOTES,
			] );
			await press( 'applied', 1 );
			expect( html() ).toEqual( [ 'Copy!', 'Copy!' ] );
			expect( saved.map( ( { id } ) => id ).sort() ).toEqual( [ 1, 2 ] );
			expect(
				registry
					.select( blockEditorStore )
					.getBlocks()
					.map(
						( { attributes }: any ) =>
							attributes.metadata.suggestion.type
					)
			).toEqual( [ 'pending-remove', 'pending-insert' ] );
		} );

		it( 'stay open when the server refuses them, without holding up the one pressed', async () => {
			const { press, html, saved } = setup(
				[ copyBlock( 1 ), copyBlock( 2 ) ],
				[ copyNote( 1 ), copyNote( 2 ) ],
				[ 2 ]
			);
			expect( await press( 'applied', 1 ) ).toEqual( [
				'Suggestion accepted.',
				'This change also shows in another block, where it is still pending.',
			] );
			expect( html()[ 0 ] ).toBe( 'Copy 1!' );
			expect( html()[ 1 ] ).toContain( '<mark' );
			expect( statusOf( saved, 1 ) ).toBe( 'applied-unsaved' );
		} );

		it( 'stay open when the one pressed is refused', async () => {
			const { press, html, saved } = setup(
				[ copyBlock( 1 ), copyBlock( 2 ) ],
				[ copyNote( 1 ), copyNote( 2 ) ],
				[ 1 ]
			);
			expect( await press( 'applied', 1 ) ).toEqual( [
				'The server said no.',
			] );
			expect( html().join() ).toMatch( /<mark.*<mark/ );
			expect( statusOf( saved, 2 ) ).toBe( 'pending' );
		} );

		it( 'stay open when their block changed since', async () => {
			const attribute = {
				type: 'attribute-set',
				attribute: 'level',
				before: 2,
				after: 3,
			};
			const proposal = ( id: number ): BlockSpec => ( {
				html: 'Heading',
				metadata: {
					noteId: [ id ],
					suggestion: {
						type: 'pending-attributes',
						commentId: id,
						after: { level: 3 },
					},
				},
			} );
			const { press, registry, saved } = setup(
				[ proposal( 1 ), proposal( 2 ) ],
				[
					copyNote( 1, {}, attribute ),
					copyNote( 2, {}, { ...attribute, before: 5 } ),
				]
			);
			expect( await press( 'applied', 1 ) ).toHaveLength( 2 );
			expect(
				registry
					.select( blockEditorStore )
					.getBlocks()
					.map( ( { attributes }: any ) => attributes.level )
			).toEqual( [ 3, 2 ] );
			expect( saved.map( ( { id } ) => id ) ).toEqual( [ 1 ] );
		} );
	} );
} );

describe( 'createDecisionBatch', () => {
	const run = async (
		changes: Record< string, any >,
		options: Record< string, any > = {}
	) => {
		const written: string[][] = [];
		const keys = Object.keys( changes );
		const batch = createDecisionBatch< string >( keys, {
			groupOf: new Map(),
			hasWork: () => true,
			write: async ( statuses ) => {
				written.push( statuses );
				return statuses.map( ( record ) => ( { record } ) );
			},
			commit: ( callback ) => callback(),
			...options,
		} );
		const results = await Promise.all(
			[ ...keys ].reverse().map( async ( key ) => {
				await batch.record( key, key );
				return [ key, await batch.change( key, changes[ key ] ) ];
			} )
		);
		return {
			batch,
			written,
			results: Object.fromEntries( results ),
		};
	};

	it( 'writes every status at once, then runs the changes in key order', async () => {
		const order: string[] = [];
		const { written, results } = await run(
			Object.fromEntries(
				[ 'a', 'b', 'c', 'd' ].map( ( key ) => [
					key,
					{ run: () => void order.push( key ) },
				] )
			),
			{ hasWork: ( key: string ) => key !== 'b' }
		);
		expect( written ).toEqual( [ [ 'd', 'c', 'b', 'a' ] ] );
		expect( order ).toEqual( [ 'a', 'c', 'd' ] );
		expect(
			Object.values( results ).every( ( { changed }: any ) => changed )
		).toBe( true );
	} );

	it( 'reports a change that throws and still runs the others', async () => {
		const error = new Error( 'No.' );
		const { batch, results } = await run( {
			a: {
				run: () => {
					throw error;
				},
			},
			b: { run: () => {} },
		} );
		expect( results ).toEqual( {
			a: { changed: false, error },
			b: { changed: true },
		} );
		expect( [ ...batch.unlanded ] ).toEqual( [ 'a' ] );
	} );

	it.each( [ false, true ] )(
		'runs none of a group when a later member is refused (while the batch runs: %s)',
		async ( refusedWhile ) => {
			const ran: string[] = [];
			const error = new Error( 'Refused.' );
			const { batch, results } = await run(
				{
					a: { run: () => void ran.push( 'a' ) },
					b: { run: () => void ran.push( 'b' ) },
					c: {
						check: ( isUnderWay: boolean ) => {
							if ( isUnderWay === refusedWhile ) {
								throw error;
							}
						},
						run: () => void ran.push( 'c' ),
					},
				},
				{
					groupOf: new Map( [
						[ 'a', 'g' ],
						[ 'c', 'g' ],
					] ),
				}
			);
			expect( ran ).toEqual( [ 'b' ] );
			expect( results.a ).toEqual( { changed: false, error } );
			expect( results.c ).toEqual( { changed: false, error } );
			expect( [ ...batch.unlanded ] ).toEqual( [ 'a', 'c' ] );
		}
	);

	it( 'takes back what ran of a group when a later member fails', async () => {
		const error = new Error( 'Broken.' );
		let content = '';
		const add = ( text: string ) => ( {
			run: () => {
				content += text;
			},
		} );
		const { batch, results } = await run(
			{
				a: add( 'a' ),
				b: add( 'b' ),
				c: {
					run: () => {
						content += 'half';
						throw error;
					},
				},
				d: add( 'd' ),
			},
			{
				groupOf: new Map( [
					[ 'a', 'g' ],
					[ 'c', 'g' ],
				] ),
				snapshot: () => {
					const before = content;
					return () => {
						content = before;
					};
				},
			}
		);
		expect( content ).toBe( 'bd' );
		expect( results ).toEqual( {
			a: { changed: false, error },
			b: { changed: true },
			c: { changed: false, error },
			d: { changed: true },
		} );
		expect( [ ...batch.unlanded ] ).toEqual( [ 'a', 'c' ] );
	} );
} );

describe( 'saveNotes', () => {
	const notes = [ 1, 2, 3, 4, 5, 6 ].map( ( id ) => ( { id } ) );
	const pathOf = ( id: number | string ) => `/notes/${ id }`;

	it( 'saves one by one when the server does not batch notes', async () => {
		for ( const refusal of [
			async () => {
				throw { code: 'rest_invalid_param' };
			},
			async () => ( {
				responses: [ 1, 2, 3, 4, 5 ].map( () => ( {
					status: 400,
					body: { code: 'rest_batch_not_allowed' },
				} ) ),
			} ),
		] ) {
			mockedFetch.mockReset();
			mockedFetch.mockImplementation( refusal );
			const save = vi.fn( async ( record: any ) => record );
			expect( await saveNotes( notes, { save, pathOf } ) ).toEqual(
				notes.map( ( record ) => ( { record } ) )
			);
			expect( save ).toHaveBeenCalledTimes( 6 );
		}
	} );

	it( 'gives each note its own error', async () => {
		const refused = { code: 'rest_cannot_edit' };
		mockedFetch.mockReset();
		mockedFetch.mockResolvedValue( {
			responses: [
				{ status: 403, body: refused },
				{ status: 200, body: { id: 2 } },
				{ status: 200, body: { id: 3 } },
				{ status: 200, body: { id: 4 } },
				{ status: 200, body: { id: 5 } },
			],
		} );
		expect(
			await saveNotes( notes, {
				save: async () => {
					throw refused;
				},
				pathOf,
			} )
		).toEqual( [
			{ error: refused },
			{ record: { id: 2 } },
			{ record: { id: 3 } },
			{ record: { id: 4 } },
			{ record: { id: 5 } },
			{ error: refused },
		] );
	} );
} );
