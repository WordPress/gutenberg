/**
 * The marker guard: content that reaches the block editor with stacked
 * markers out of canonical order (a real-time collaboration merge) is put in
 * order once, the same way on every peer, keeping every marker.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { RegistryProvider, createRegistry } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import {
	createBlock,
	getBlockTypes,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import {
	findSuggestionText,
	registerSuggestionFormat,
	unregisterSuggestionFormats,
} from '../../inline-suggestions';
import SuggestionMarkerGuard from '../suggestion-marker-guard';
import {
	SuggestionSessionProvider,
	useSuggestionSessionActions,
} from '../suggestion-session';

// Attribute values are `unknown` in the store types; the tests read them
// as the blocks define them.
const attributesOf = ( registry: any, clientId: string ): any =>
	registry.select( blockEditorStore ).getBlockAttributes( clientId );

vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

// The sessions `useActiveCollaborators` finds, if any.
const { sessions } = vi.hoisted( () => ( {
	sessions: { current: null as any[] | null },
} ) );

vi.mock(
	import( '../../../../../core-data/src/sync' ),
	async ( importOriginal ) => ( {
		...( await importOriginal() ),
		getSyncManager: () =>
			sessions.current
				? ( {
						getAwareness: () => ( {
							setUp() {},
							getCurrentState: () => sessions.current,
							onStateChange: () => () => {},
						} ),
					} as any )
				: undefined,
	} )
);

const BLOCK = 'core/test-guard-paragraph';

const mark = ( id: number, inner: string ) =>
	`<mark data-suggestion-id="${ id }" data-suggestion-type="del" data-author="${ id }" class="wp-suggestion-del">${ inner }</mark>`;

/**
 * A stand-in for core-data's comment lookups: `lookups` maps a note id to
 * the note, to a REST error, or to nothing while the request is in flight.
 *
 * @param registry Registry.
 * @param userId   The current user's id, if known.
 */
function registerNotes( registry: any, userId?: number ) {
	registry.registerStore( 'core', {
		reducer: ( state: any = {}, action: any ) =>
			action.type === 'SET' ? { ...state, ...action.lookups } : state,
		actions: { set: ( lookups: any ) => ( { type: 'SET', lookups } ) },
		selectors: {
			getEntityRecord: ( state: any, _kind: any, _name: any, id: any ) =>
				state[ id ]?.note,
			__experimentalGetEntityRecordNoResolver: (
				state: any,
				_kind: any,
				_name: any,
				id: any
			) => state[ id ]?.note,
			hasFinishedResolution: ( state: any, _selector: any, args: any ) =>
				args[ 2 ] in state,
			getResolutionError: ( state: any, _selector: any, args: any ) =>
				state[ args[ 2 ] ]?.error,
			getCurrentUser: () => ( userId ? { id: userId } : undefined ),
		},
	} );
	registry.registerStore( 'core/editor', {
		reducer: () => ( {} ),
		selectors: {
			getCurrentPostId: () => 10,
			getCurrentPostType: () => 'post',
		},
	} );
}

function setup(
	html: string,
	{ notes = false, userId }: { notes?: boolean; userId?: number } = {}
) {
	const registry = createRegistry();
	registry.register( blockEditorStore );
	if ( notes ) {
		registerNotes( registry, userId );
	}
	const block = createBlock( BLOCK, {
		content: RichTextData.fromHTMLString( html ),
	} );
	registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );
	const writes = vi.spyOn(
		registry.dispatch( blockEditorStore ),
		'updateBlockAttributes'
	);
	let session: any;
	function CaptureSession() {
		session = useSuggestionSessionActions();
		return null;
	}
	render(
		<RegistryProvider value={ registry }>
			<SuggestionSessionProvider>
				<CaptureSession />
				<SuggestionMarkerGuard />
			</SuggestionSessionProvider>
		</RegistryProvider>
	);
	const content = () => attributesOf( registry, block.clientId ).content;
	return { registry, block, writes, content, session };
}

describe( 'SuggestionMarkerGuard', () => {
	beforeAll( () => {
		registerSuggestionFormat();
		registerBlockType( BLOCK, {
			apiVersion: 3,
			title: 'Guard paragraph',
			category: 'text',
			attributes: { content: { type: 'rich-text' } },
			save: () => null,
		} as any );
	} );

	afterAll( () => {
		unregisterSuggestionFormats();
		getBlockTypes().forEach( ( type ) => unregisterBlockType( type.name ) );
	} );

	it( 'puts a merged stack in canonical order once, keeping both markers', async () => {
		const { writes, content } = setup(
			`a${ mark( 21, `b${ mark( 20, 'cd' ) }` ) }e`
		);
		expect( findSuggestionText( content(), 20 ) ).toBe( 'cd' );
		expect( findSuggestionText( content(), 21 ) ).toBe( 'bcd' );
		expect( content().toHTMLString() ).toBe(
			`a${ mark( 21, 'b' ) }${ mark( 20, mark( 21, 'cd' ) ) }e`
		);
		expect( writes ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not count a correction as something the user did', async () => {
		const { registry, block, content, session } = setup( 'plain' );
		const before = session.getLastContentCaptureSeq();
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( block.clientId, {
					content: RichTextData.fromHTMLString(
						`x${ mark( 9, `y${ mark( 4, 'z' ) }` ) }`
					),
				} );
		} );
		expect( findSuggestionText( content(), 9 ) ).toBe( 'yz' );
		expect( session.getLastContentCaptureSeq() ).toBe( before );
	} );

	it( 'leaves a canonical stack alone', async () => {
		const { writes } = setup(
			`a${ mark( 20, `b${ mark( 21, 'cd' ) }` ) }e`
		);
		expect( writes ).not.toHaveBeenCalled();
	} );

	it( 'resolves content that arrives later, and only touches what needs it', async () => {
		const { registry, block, writes, content } = setup( 'plain' );
		expect( writes ).not.toHaveBeenCalled();
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( block.clientId, {
					content: RichTextData.fromHTMLString(
						`x${ mark( 9, `y${ mark( 4, 'z' ) }` ) }`
					),
				} );
		} );
		expect( findSuggestionText( content(), 4 ) ).toBe( 'z' );
		expect( findSuggestionText( content(), 9 ) ).toBe( 'yz' );
		// The incoming write plus one correction.
		expect( writes ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'leaves a correction to its elected peer when a sync replaces the block', async () => {
		// User 21 deleted "bcd" and user 20 "def". The merge gave "ef" to
		// user 21, and user 20 is the one to take it back.
		const { registry } = setup( `a${ mark( 21, 'bcd' ) }ef`, {
			notes: true,
			userId: 21,
		} );
		const merged = `a${ mark( 21, `bc${ mark( 20, 'd' ) }ef` ) }`;
		const block = createBlock( BLOCK, {
			content: RichTextData.fromHTMLString( merged ),
		} );
		await act( async () => {
			registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );
		} );
		expect(
			attributesOf( registry, block.clientId ).content.toHTMLString()
		).toBe( merged );
	} );

	it( 'leaves the first correction to an older tab of the same user', async () => {
		const session = ( clientId: number, isMe: boolean ) => ( {
			clientId,
			isMe,
			isConnected: true,
			collaboratorInfo: {
				id: 21,
				name: 'Reviewer',
				slug: 'reviewer',
				avatar_urls: {},
				browserType: 'Chrome',
				enteredAt: isMe ? 2 : 1,
			},
		} );
		sessions.current = [ session( 1, false ), session( 2, true ) ];
		try {
			const { writes } = setup(
				`a${ mark( 21, `b${ mark( 20, 'cd' ) }` ) }e`,
				{ notes: true, userId: 21 }
			);
			expect( writes ).not.toHaveBeenCalled();
		} finally {
			sessions.current = null;
		}
	} );

	it( 'restores a swapped marker once its note loads as pending', async () => {
		const { registry, block, content } = setup( `a${ mark( 20, 'bc' ) }`, {
			notes: true,
			userId: 20,
		} );
		const pending = ( id: number ) => ( {
			note: {
				id,
				post: 10,
				type: 'note',
				parent: 0,
				author: id,
				status: 'hold',
				meta: { _wp_suggestion_status: 'pending' },
			},
		} );
		await act( async () => {
			registry.dispatch( 'core' ).set( { 21: pending( 21 ) } );
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( block.clientId, {
					content: RichTextData.fromHTMLString(
						`a${ mark( 21, 'bc' ) }`
					),
				} );
		} );
		expect( findSuggestionText( content(), 20 ) ).toBe( '' );

		await act( async () => {
			registry.dispatch( 'core' ).set( { 20: pending( 20 ) } );
		} );
		expect( findSuggestionText( content(), 20 ) ).toBe( 'bc' );
	} );

	it( 'drops a peer marker once the server says its note does not exist', async () => {
		const { registry, block, content } = setup( 'abc', { notes: true } );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( block.clientId, {
					content: RichTextData.fromHTMLString(
						`a${ mark( 501, 'b' ) }${ mark( 7, 'c' ) }`
					),
				} );
		} );
		// Still being looked up: kept, a peer's marker can beat its note.
		expect( findSuggestionText( content(), 501 ) ).toBe( 'b' );
		await act( async () => {
			registry.dispatch( 'core' ).set( {
				501: {
					error: {
						code: 'rest_comment_invalid_id',
						data: { status: 404 },
					},
				},
				7: { note: { id: 7, post: 10, type: 'note' } },
			} );
		} );
		expect( content().toHTMLString() ).toBe( `ab${ mark( 7, 'c' ) }` );
	} );

	it( 'keeps a peer marker whose lookup failed for another reason', async () => {
		const { registry, block, content } = setup( 'abc', { notes: true } );
		await act( async () => {
			registry.dispatch( 'core' ).set( {
				501: { error: { code: 'fetch_error' } },
			} );
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( block.clientId, {
					content: RichTextData.fromHTMLString(
						`a${ mark( 501, 'b' ) }c`
					),
				} );
		} );
		expect( findSuggestionText( content(), 501 ) ).toBe( 'b' );
	} );

	it( 'drops a marker pointing at a note on another post', async () => {
		const { registry, block, content } = setup( 'abc', { notes: true } );
		await act( async () => {
			registry.dispatch( 'core' ).set( {
				501: { note: { id: 501, post: 99, type: 'note' } },
			} );
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( block.clientId, {
					content: RichTextData.fromHTMLString(
						`a${ mark( 501, 'b' ) }c`
					),
				} );
		} );
		expect( content().toHTMLString() ).toBe( 'abc' );
	} );
} );
