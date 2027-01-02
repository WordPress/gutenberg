import {
	afterAll,
	afterEach,
	beforeAll,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { render, act } from '@testing-library/react';
import {
	RegistryProvider,
	createReduxStore,
	createRegistry,
} from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as noticesStore } from '@wordpress/notices';
import {
	RichTextData,
	registerFormatType,
	unregisterFormatType,
} from '@wordpress/rich-text';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
	getBlockTypes,
	setDefaultBlockName,
} from '@wordpress/blocks';
import { noteFormat } from '../../collab-sidebar/format';
import { NOTE_FORMAT_NAME } from '../../collab-sidebar/constants';
import SuggestionStoreInterceptor, {
	diffAttributes,
	shallowAttributeEquals,
	adoptSystemMetadata,
	adoptNoteMarkers,
	stripSystemMetadata,
	isAcceptedSuggestionChange,
	isAppliedRemoval,
	isPartOfPendingInsertion,
	topLevelRemoved,
	withSuggestionMarker,
	lcsClientIds,
	stableSiblingSet,
	pairReplacedBlocks,
} from '../store-interceptor';
import { getSuggestionNote } from '../suggestion-store';
import {
	SuggestionSessionProvider,
	useSuggestionSession,
} from '../suggestion-session';
import { takeWithdrawnAnchor } from '../decision-state';
import {
	PAYLOAD_MAX_BYTES,
	buildSuggestionPayload,
	payloadByteLength,
} from '../operations';
import { store as editorStore } from '../../../store';
import { unlock } from '../../../lock-unlock';

// Attribute values are `unknown` in the store types; the tests read them
// as the blocks define them.
const attributesOf = ( registry: any, clientId: string ): any =>
	registry.select( blockEditorStore ).getBlockAttributes( clientId );

// Block metadata is `unknown` in the store types; read its marker.
function blockMarkerOf( attributes: any ): Record< string, any > | undefined {
	return attributes?.metadata?.suggestion;
}

// The editor store pulls in `@wordpress/viewport`, which reads
// `window.matchMedia` while loading.
vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

// Suggesting is only offered with the Suggestion mode experiment on.
window.__experimentalSuggestionMode = true;

describe( 'shallowAttributeEquals', () => {
	it( 'treats reference-equal values as equal', () => {
		const obj = { a: 1 };
		expect( shallowAttributeEquals( obj, obj ) ).toBe( true );
	} );

	it( 'returns true for primitives that match', () => {
		expect( shallowAttributeEquals( 1, 1 ) ).toBe( true );
		expect( shallowAttributeEquals( 'a', 'a' ) ).toBe( true );
	} );

	it( 'returns false when only one side is null/undefined', () => {
		expect( shallowAttributeEquals( null, {} ) ).toBe( false );
		expect( shallowAttributeEquals( undefined, '' ) ).toBe( false );
	} );

	it( 'compares plain objects by structure', () => {
		expect( shallowAttributeEquals( { a: 1, b: 2 }, { a: 1, b: 2 } ) ).toBe(
			true
		);
	} );
} );

describe( 'diffAttributes', () => {
	it( 'returns null when attributes are unchanged', () => {
		expect(
			diffAttributes( { content: 'a' }, { content: 'a' } )
		).toBeNull();
	} );

	it( 'detects changed values and emits matching restore', () => {
		expect( diffAttributes( { level: 2 }, { level: 3 } ) ).toEqual( {
			changed: { level: 3 },
			restore: { level: 2 },
		} );
	} );

	it( 'detects added keys (no previous value to restore)', () => {
		expect( diffAttributes( {}, { url: 'https://example.test' } ) ).toEqual(
			{
				changed: { url: 'https://example.test' },
				restore: { url: undefined },
			}
		);
	} );

	it( 'detects removed keys and includes them in restore', () => {
		expect( diffAttributes( { align: 'center' }, {} ) ).toEqual( {
			changed: { align: undefined },
			restore: { align: 'center' },
		} );
	} );

	it( 'collects multiple changes in one delta', () => {
		const delta = diffAttributes(
			{ level: 2, content: 'Hi' },
			{ level: 3, content: 'Hi' }
		);
		expect( delta ).toEqual( {
			changed: { level: 3 },
			restore: { level: 2 },
		} );
	} );
} );

describe( 'adoptSystemMetadata', () => {
	it( 'returns the same reference when no system metadata key changed', () => {
		const previous = { content: 'Hi', metadata: { name: 'Greeting' } };
		const current = { content: 'Hi', metadata: { name: 'Greeting' } };
		expect( adoptSystemMetadata( previous, current ) ).toBe( previous );
	} );

	it( 'folds a newly-added noteId into the snapshot', () => {
		const previous = { content: 'Hi', metadata: {} };
		const current = { content: 'Hi', metadata: { noteId: 42 } };
		const adopted = adoptSystemMetadata( previous, current );
		expect( adopted ).not.toBe( previous );
		expect( adopted ).toEqual( {
			content: 'Hi',
			metadata: { noteId: 42 },
		} );
	} );

	it( 'folds a changed noteId into the snapshot', () => {
		const previous = { metadata: { noteId: 1 } };
		const current = { metadata: { noteId: 2 } };
		expect( adoptSystemMetadata( previous, current ) ).toEqual( {
			metadata: { noteId: 2 },
		} );
	} );

	it( 'removes noteId when current no longer has one', () => {
		const previous = { metadata: { noteId: 7, name: 'Keep' } };
		const current = { metadata: { name: 'Keep' } };
		expect( adoptSystemMetadata( previous, current ) ).toEqual( {
			metadata: { name: 'Keep' },
		} );
	} );

	it( 'preserves user-managed metadata keys when adopting noteId', () => {
		const previous = { metadata: { name: 'Greeting' } };
		const current = { metadata: { name: 'Greeting', noteId: 9 } };
		expect( adoptSystemMetadata( previous, current ) ).toEqual( {
			metadata: { name: 'Greeting', noteId: 9 },
		} );
	} );

	it( 'never folds non-system metadata keys', () => {
		const previous = { metadata: { bindings: { a: 1 } } };
		const current = { metadata: { bindings: { b: 2 } } };
		// `bindings` is a user-managed key — should be left alone for the
		// regular diff to handle.
		expect( adoptSystemMetadata( previous, current ) ).toBe( previous );
	} );
} );

describe( 'adoptNoteMarkers', () => {
	beforeAll( () => {
		registerFormatType( NOTE_FORMAT_NAME, noteFormat );
	} );

	afterAll( () => {
		unregisterFormatType( NOTE_FORMAT_NAME );
	} );

	const rich = ( html: string ) => RichTextData.fromHTMLString( html );

	it( 'adopts a note marker wrapped around existing text', () => {
		const previous = { content: rich( 'Keep going.' ) };
		const current = {
			content: rich(
				'Keep <mark data-id="new" class="wp-note">going</mark>.'
			),
		};
		expect( adoptNoteMarkers( previous, current ) ).toEqual( current );
	} );

	it( 'adopts a marker whose id changed', () => {
		const previous = {
			content: rich(
				'Keep <mark data-id="new" class="wp-note">going</mark>.'
			),
		};
		const current = {
			content: rich(
				'Keep <mark data-id="12" class="wp-note">going</mark>.'
			),
		};
		expect( adoptNoteMarkers( previous, current ) ).toEqual( current );
	} );

	it( 'adopts a removed marker', () => {
		const previous = {
			content: rich(
				'Keep <mark data-id="12" class="wp-note">going</mark>.'
			),
		};
		const current = { content: rich( 'Keep going.' ) };
		expect( adoptNoteMarkers( previous, current ) ).toEqual( current );
	} );

	it( 'leaves a text edit next to a marker for the diff', () => {
		const previous = { content: rich( 'Keep going.' ) };
		const current = {
			content: rich(
				'Keep <mark data-id="12" class="wp-note">going</mark> on.'
			),
		};
		expect( adoptNoteMarkers( previous, current ) ).toBe( previous );
	} );

	it( 'leaves a highlight format for the diff', () => {
		const previous = { content: rich( 'Keep going.' ) };
		const current = {
			content: rich(
				'Keep <mark class="has-inline-color">going</mark>.'
			),
		};
		expect( adoptNoteMarkers( previous, current ) ).toBe( previous );
	} );

	it( 'adopts a marker added to a string attribute', () => {
		const previous = { value: 'Keep going.' };
		const current = {
			value: 'Keep <mark data-id="12" class="wp-note">going</mark>.',
		};
		expect( adoptNoteMarkers( previous, current ) ).toEqual( current );
	} );
} );

/*
 * `setEditorIntent( 'suggest' )` reads the current post so it can discard a
 * staged status edit, and both reads go through `core`. These registries are
 * minimal, so answer the two selectors with nothing.
 */
function createStubCoreStore(
	comments: Record< number, any > = {},
	currentUserId?: number
) {
	return createReduxStore( 'core', {
		reducer: ( state: any = { userId: currentUserId }, action: any ) =>
			action.type === 'RECEIVE_CURRENT_USER'
				? { userId: action.id }
				: state,
		actions: {
			receiveCurrentUser: ( id: number ) => ( {
				type: 'RECEIVE_CURRENT_USER',
				id,
			} ),
		},
		selectors: {
			getCurrentUser: ( state: any ) =>
				state.userId === undefined ? undefined : { id: state.userId },
			getRawEntityRecord: () => undefined,
			getEntityRecordEdits: () => undefined,
			getEntityRecord: (
				state: any,
				kind: string,
				name: string,
				id: number
			) =>
				kind === 'root' && name === 'comment'
					? comments[ id ]
					: undefined,
		},
	} );
}

describe( 'SuggestionStoreInterceptor (integration)', () => {
	const TEST_BLOCK_NAME = 'core/test-suggestion-block';

	beforeAll( () => {
		registerBlockType( TEST_BLOCK_NAME, {
			apiVersion: 3,
			attributes: {
				content: { type: 'string', default: '' },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Suggestion Block',
		} );
	} );

	afterEach( () => {
		// The deferral tests below set a default block name; reset it so the
		// removal tests keep their no-auto-inserted-default-block setup.
		setDefaultBlockName( null as any );
	} );

	afterAll( () => {
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	function setup( {
		initialBlocks,
		comments,
		currentUserId,
	}: {
		initialBlocks?: any[];
		comments?: Record< number, any >;
		currentUserId?: number;
	} = {} ) {
		const registry = createRegistry();
		registry.register( noticesStore );
		// `preferencesStore` is required by `setEditorIntent` on branches
		// where the intent is persisted as a preference; later branches
		// switched to in-memory session state and ignore it. Registering
		// it here keeps the test portable across the stacked PR set.
		registry.register( preferencesStore );
		registry.register( blockEditorStore );
		registry.register( editorStore );
		registry.register( createStubCoreStore( comments, currentUserId ) );
		unlock( registry.dispatch( editorStore ) ).setEditorIntent( 'suggest' );

		const block =
			initialBlocks?.[ 0 ] ??
			createBlock( TEST_BLOCK_NAME, { content: 'Hello' } );
		const blocks = initialBlocks ?? [ block ];
		registry.dispatch( blockEditorStore ).resetBlocks( blocks );

		let overlayHandle: ReturnType< typeof useSuggestionSession >;
		function CaptureOverlay() {
			overlayHandle = useSuggestionSession();
			return null;
		}

		const wrapper = ( { children }: { children?: React.ReactNode } ) => (
			<RegistryProvider value={ registry }>
				<SuggestionSessionProvider>
					{ children }
				</SuggestionSessionProvider>
			</RegistryProvider>
		);

		render(
			<>
				<CaptureOverlay />
				<SuggestionStoreInterceptor />
			</>,
			{ wrapper }
		);

		return {
			registry,
			clientId: block.clientId,
			getOverlay: () => overlayHandle,
		};
	}

	const markerOf = ( registry: any, clientId: string ) =>
		attributesOf( registry, clientId )?.metadata?.suggestion;
	const proposalOf = ( registry: any, clientId: string ) =>
		markerOf( registry, clientId )?.after;
	const captureOf = ( getOverlay: () => any, clientId: string ) =>
		getOverlay().getStructuralCaptures().get( clientId )?.op;

	async function flushSubscribers() {
		// `registry.subscribe` callbacks are scheduled asynchronously after
		// dispatches; one microtask flush is enough for the interceptor's
		// post-dispatch reaction to run.
		await act( async () => {
			await Promise.resolve();
		} );
	}

	it( 'stamps the author on a marker when the user resolves after the session starts', async () => {
		const { registry, clientId } = setup();
		await act( async () => {
			( registry.dispatch( 'core' ) as any ).receiveCurrentUser( 7 );
		} );

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, { content: 'Changed' } );
		} );
		await flushSubscribers();

		expect( markerOf( registry, clientId ) ).toMatchObject( {
			type: 'pending-attributes',
			authorId: 7,
		} );
	} );

	function appliedRemovalNote( id: number, clientId: string ) {
		return {
			id,
			status: 'approved',
			meta: {
				_wp_suggestion_status: 'applied',
				_wp_suggestion: JSON.stringify( {
					schemaVersion: 2,
					blockName: TEST_BLOCK_NAME,
					baseRevision: null,
					operations: [
						{
							type: 'block-remove',
							clientId,
							blockName: TEST_BLOCK_NAME,
						},
					],
				} ),
			},
		};
	}

	// What the provider does once auto-save creates the note.
	async function linkNote( registry: any, clientId: string, id: number ) {
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, {
					metadata: {
						...attributesOf( registry, clientId ).metadata,
						noteId: id,
					},
				} );
		} );
		await flushSubscribers();
	}

	it( 'preserves a programmatic metadata.noteId update on the live block', async () => {
		// This is the regression scenario from the suggestion provider:
		// after creating a note comment it calls
		// `updateBlockAttributes(clientId, { metadata: { noteId } })` to
		// link the block to its note. Without the fix, the interceptor
		// reverted that update and the note appeared orphaned in the sidebar.
		const { registry, clientId } = setup();

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, {
					metadata: { noteId: 42 },
				} );
		} );
		await flushSubscribers();

		const liveAttributes = attributesOf( registry, clientId );

		expect( liveAttributes?.metadata?.noteId ).toBe( 42 );
		// The system update must NOT leak into the overlay.
		expect( proposalOf( registry, clientId )?.metadata ).toBeUndefined();
	} );

	it( 'preserves metadata.noteId while still intercepting other attribute changes', async () => {
		const { registry, clientId } = setup();

		// First, link the block to a note (as the suggestion provider would).
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, { metadata: { noteId: 7 } } );
		} );
		await flushSubscribers();

		// Then simulate a direct user-driven mutation of `content` (the kind
		// of bypass the interceptor was added for, e.g. a block-switcher
		// variation picker calling `updateBlockAttributes` directly).
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, { content: 'Edited' } );
		} );
		await flushSubscribers();

		const liveAttributes = attributesOf( registry, clientId );

		// noteId is preserved on the live block (system linkage).
		expect( liveAttributes?.metadata?.noteId ).toBe( 7 );
		// The user content edit is reverted to the baseline.
		expect( liveAttributes?.content ).toBe( 'Hello' );
		// The user content edit IS captured in the overlay.
		expect( proposalOf( registry, clientId )?.content ).toBe( 'Edited' );
		// noteId never appears in the overlay.
		expect( proposalOf( registry, clientId )?.metadata ).toBeUndefined();
	} );

	it( 'preserves metadata.noteId when reverting a same-tick combined mutation', async () => {
		const { registry, clientId } = setup();

		// A direct dispatch that touches both `content` (user-style) and
		// `metadata.noteId` (system-style) at the same time. The interceptor
		// must keep the noteId on the live block while still routing the
		// content change into the overlay.
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, {
					content: 'Edited',
					metadata: { noteId: 11 },
				} );
		} );
		await flushSubscribers();

		const liveAttributes = attributesOf( registry, clientId );

		expect( liveAttributes?.metadata?.noteId ).toBe( 11 );
		expect( liveAttributes?.content ).toBe( 'Hello' );
		expect( proposalOf( registry, clientId )?.content ).toBe( 'Edited' );
	} );

	it( 'lands an apply-style mutation on the live block when bypass is requested', async () => {
		// The accept/reject suggestion flow calls `updateBlockAttributes`
		// directly on the block-editor store. Without an explicit bypass
		// the interceptor would mistake the apply for a user edit and
		// revert it — so "Accept suggestion" would silently no-op while
		// in Suggest mode. The provider opts into a bypass for the apply
		// dispatch and clears the overlay so the new attributes become
		// the new baseline.
		const { registry, clientId, getOverlay } = setup();

		// User had a pending suggestion overlay on this block.
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, { content: 'Suggested' } );
		} );
		await flushSubscribers();

		// Sanity: the user-style edit was reverted into the overlay.
		expect( attributesOf( registry, clientId )?.content ).toBe( 'Hello' );

		// Now run the apply path the way the provider will: ask the
		// interceptor to bypass the next dispatch, and write the applied
		// attributes together with the cleared proposal.
		await act( async () => {
			const { suggestion, ...metadata } =
				attributesOf( registry, clientId ).metadata ?? {};
			getOverlay().requestInterceptorBypass( clientId );
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, {
					content: 'Applied',
					metadata,
				} );
		} );
		await flushSubscribers();

		const liveAttributes = attributesOf( registry, clientId );

		// The applied attributes land on the live block — they aren't
		// reverted to baseline.
		expect( liveAttributes?.content ).toBe( 'Applied' );
		// The overlay entry is gone, so future edits start from a fresh
		// baseline that reflects the applied state.
		expect( markerOf( registry, clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, clientId ) ).toBeUndefined();

		// A subsequent user-style edit is still intercepted normally and
		// rebaselines against the post-apply attributes.
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, { content: 'After apply' } );
		} );
		await flushSubscribers();

		expect( attributesOf( registry, clientId )?.content ).toBe( 'Applied' );
		expect( proposalOf( registry, clientId )?.content ).toBe(
			'After apply'
		);
	} );

	it( 'turns a direct attribute dispatch into a pending-attributes marker on the live block', async () => {
		const { registry, clientId } = setup();

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, { content: 'Edited' } );
		} );
		await flushSubscribers();

		const attrs = attributesOf( registry, clientId );
		expect( attrs.content ).toBe( 'Hello' );
		expect( blockMarkerOf( attrs ) ).toEqual( {
			type: 'pending-attributes',
			authorId: null,
			after: { content: 'Edited' },
		} );
	} );

	describe( 'a change to a value a linked note already suggests', () => {
		function contentNote( id: number, status: string ) {
			return {
				id,
				status: 'hold',
				meta: {
					_wp_suggestion_status: status,
					_wp_suggestion: JSON.stringify( {
						schemaVersion: 2,
						blockName: TEST_BLOCK_NAME,
						baseRevision: null,
						operations: [
							{
								type: 'attribute-set',
								attribute: 'content',
								before: 'Hello',
								after: 'Suggested',
							},
						],
					} ),
				},
			};
		}

		async function suggestContent( status: string ) {
			const result = setup( {
				comments: { 7: contentNote( 7, status ) },
			} );
			const { registry, clientId } = result;
			await act( async () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( clientId, {
						content: 'Suggested',
					} );
			} );
			await flushSubscribers();
			await linkNote( registry, clientId, 7 );
			return result;
		}

		// A linked note can also be an earlier, already accepted one.
		it.each( [ 'pending', 'applied' ] )(
			'keeps the suggestion pending when the same value is picked again and the note reads %s',
			async ( status ) => {
				const { registry, clientId } = await suggestContent( status );

				await act( async () => {
					registry
						.dispatch( blockEditorStore )
						.updateBlockAttributes( clientId, {
							content: 'Suggested',
						} );
				} );
				await flushSubscribers();

				expect( attributesOf( registry, clientId ).content ).toBe(
					'Hello'
				);
				expect( proposalOf( registry, clientId ) ).toEqual( {
					content: 'Suggested',
				} );
			}
		);

		it( 'keeps every suggestion pending when a multi-selection change repeats one of them', async () => {
			const blocks = [ 'Hello', 'Other' ].map( ( content ) =>
				createBlock( TEST_BLOCK_NAME, { content } )
			);
			const [ first, second ] = blocks.map( ( b ) => b.clientId );
			const { registry } = setup( {
				initialBlocks: blocks,
				comments: { 7: contentNote( 7, 'pending' ) },
			} );
			await act( async () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( first, { content: 'Suggested' } );
			} );
			await flushSubscribers();
			await linkNote( registry, first, 7 );

			await act( async () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( [ first, second ], {
						content: 'Suggested',
					} );
			} );
			await flushSubscribers();

			expect( attributesOf( registry, first ).content ).toBe( 'Hello' );
			expect( attributesOf( registry, second ).content ).toBe( 'Other' );
			for ( const clientId of [ first, second ] ) {
				expect( proposalOf( registry, clientId ) ).toEqual( {
					content: 'Suggested',
				} );
			}
		} );

		// The two halves of an accept reach a peer separately: the block
		// change through the document, the decision through the note.
		it.each( [ 'pending', 'applied-unsaved' ] )(
			'adopts an accept from another client while the note reads %s',
			async ( status ) => {
				const { registry, clientId } = await suggestContent( status );

				await act( async () => {
					registry
						.dispatch( blockEditorStore )
						.updateBlockAttributes( clientId, {
							content: 'Suggested',
							metadata: { noteId: 7 },
						} );
				} );
				await flushSubscribers();

				expect( attributesOf( registry, clientId ).content ).toBe(
					'Suggested'
				);
				expect( markerOf( registry, clientId ) ).toBeUndefined();
			}
		);
	} );

	it( 'captures the first edit after a bypass that was left over from Editing', async () => {
		const { registry, clientId, getOverlay } = setup();
		const { setEditorIntent } = unlock( registry.dispatch( editorStore ) );
		await act( async () => setEditorIntent( 'edit' ) );
		await act( async () => {
			getOverlay().requestInterceptorBypass( clientId );
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, { content: 'Corrected' } );
		} );
		await act( async () => setEditorIntent( 'suggest' ) );

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, { content: 'Edited' } );
		} );
		await flushSubscribers();

		expect( markerOf( registry, clientId ) ).toMatchObject( {
			type: 'pending-attributes',
		} );
	} );

	it( 'stamps a store-level proposal above earlier structural captures', async () => {
		const { registry, clientId, getOverlay } = setup();
		const before = getOverlay().getLastContentCaptureSeq();

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, { content: 'Edited' } );
		} );
		await flushSubscribers();

		expect( getOverlay().getLastContentCaptureSeq() ).toBeGreaterThan(
			before
		);
	} );

	it( 'folds a copied proposal into a new insertion instead of carrying it on the marker', async () => {
		// A split tail or a Duplicate copies the source block's attributes,
		// marker included. The new block is an insertion: what was proposed
		// on the source is simply its content now.
		const { registry } = setup();
		const inserted = createBlock( TEST_BLOCK_NAME, {
			content: 'Hello',
			metadata: {
				suggestion: {
					type: 'pending-attributes',
					after: { content: 'Proposed' },
				},
			},
		} );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( inserted, 1, undefined, false );
		} );
		await flushSubscribers();

		const attrs = attributesOf( registry, inserted.clientId );
		expect( attrs.content ).toBe( 'Proposed' );
		expect( blockMarkerOf( attrs ) ).toEqual( {
			type: 'pending-insert',
			authorId: null,
		} );
	} );

	it( 'a multi-selection attribute change becomes one marker per block', async () => {
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const { registry } = setup( { initialBlocks: [ a, b ] } );

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( [ a.clientId, b.clientId ], {
					content: 'Both',
				} );
		} );
		await flushSubscribers();

		for ( const block of [ a, b ] ) {
			const attrs = attributesOf( registry, block.clientId );
			expect( attrs.content ).toBe( block.attributes.content );
			expect( blockMarkerOf( attrs ) ).toEqual( {
				type: 'pending-attributes',
				authorId: null,
				after: { content: 'Both' },
			} );
		}
	} );

	it( 'tags a removed block with metadata.suggestion = pending-remove and records a block-remove capture', async () => {
		// In Suggest mode a `removeBlock` dispatch must not actually remove
		// the block — the apply-and-tag flow re-inserts the subtree at its
		// previous position and marks it pending-remove. Auto-save reads
		// the structural op from the overlay and persists it as a comment;
		// Apply later runs the real removeBlock, Reject just clears the
		// marker.
		const { registry, clientId, getOverlay } = setup();

		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( clientId );
		} );
		await flushSubscribers();

		const liveBlocks = registry.select( blockEditorStore ).getBlocks();
		expect( liveBlocks ).toHaveLength( 1 );
		expect( liveBlocks[ 0 ].clientId ).toBe( clientId );
		expect( liveBlocks[ 0 ].attributes?.metadata?.suggestion ).toEqual( {
			type: 'pending-remove',
			authorId: null,
		} );

		// The marker is system metadata — it must NOT leak into the user
		// overlay (the overlay represents user-pending edits, not provider-
		// internal linkage).
		expect( proposalOf( registry, clientId )?.metadata ).toBeUndefined();

		// The structural op slot drives auto-save persistence.
		expect( captureOf( getOverlay, clientId ) ).toMatchObject( {
			type: 'block-remove',
			clientId,
			blockName: TEST_BLOCK_NAME,
		} );
	} );

	it( 'records a removal or insertion of a large block as a capture that fits a payload', async () => {
		const RICH = 'core/test-suggestion-rich-block';
		registerBlockType( RICH, {
			apiVersion: 3,
			attributes: {
				content: { type: 'rich-text', source: 'rich-text' },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Suggestion Rich Block',
		} );
		const text = 'Lorem ipsum dolor sit amet. '.repeat( 4000 );
		const removed = createBlock( RICH, { content: text } );
		const kept = createBlock( TEST_BLOCK_NAME, { content: 'Kept' } );
		const { registry, getOverlay } = setup( {
			initialBlocks: [ kept, removed ],
		} );
		expect( text.length ).toBeGreaterThan( PAYLOAD_MAX_BYTES );

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.removeBlock( removed.clientId );
		} );
		await flushSubscribers();
		const inserted = createBlock( RICH, { content: text } );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( inserted, 2, undefined, false );
		} );
		await flushSubscribers();

		for ( const [ clientId, type ] of [
			[ removed.clientId, 'block-remove' ],
			[ inserted.clientId, 'block-insert-after' ],
		] ) {
			const op = captureOf( getOverlay, clientId );
			expect( op ).toMatchObject( { type, blockName: RICH } );
			// The block's text, cut short, and not the block.
			expect( op ).not.toHaveProperty( 'block' );
			expect( op.excerpt.startsWith( 'Lorem ipsum' ) ).toBe( true );
			expect(
				payloadByteLength(
					buildSuggestionPayload( {
						blockName: RICH,
						baseRevision: null,
						operations: [ op ],
					} )
				)
			).toBeLessThan( 2048 );
		}
	} );

	it( 'keeps the pending-remove marker after a follow-up dispatch fires the subscribe loop again', async () => {
		// Regression: a follow-up store update (a sync echo, an unrelated
		// dispatch, or React batching draining a second tick) used to find
		// the re-inserted block missing from the snapshot and route it
		// through the new-block branch — overwriting the pending-remove
		// marker with pending-insert and the structural op from
		// `block-remove` to `block-insert-after`.
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const c = createBlock( TEST_BLOCK_NAME, { content: 'C' } );
		const { registry, getOverlay } = setup( {
			initialBlocks: [ a, b, c ],
		} );

		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( b.clientId );
		} );
		await flushSubscribers();

		// Sanity: the first fire tagged the re-inserted block as
		// pending-remove and recorded the matching structural op.
		expect(
			blockMarkerOf( attributesOf( registry, b.clientId ) )?.type
		).toBe( 'pending-remove' );
		expect( captureOf( getOverlay, b.clientId )?.type ).toBe(
			'block-remove'
		);

		// Trigger a second subscribe fire by dispatching an unrelated
		// store update. This is the same code path a YJS sync echo or a
		// follow-up editor action exercises in the wild.
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( a.clientId, { content: 'A!' } );
		} );
		await flushSubscribers();

		// The re-inserted block must still carry the pending-remove
		// marker and its structural op must still describe a removal.
		expect(
			blockMarkerOf( attributesOf( registry, b.clientId ) )?.type
		).toBe( 'pending-remove' );
		expect( captureOf( getOverlay, b.clientId )?.type ).toBe(
			'block-remove'
		);
	} );

	it( 'adopts a removal that arrives bundled with its marker-clear (apply of pending-remove via sync)', async () => {
		// Regression: when another client clicks "Apply" on a
		// pending-remove suggestion, the resulting marker-clear and
		// removeBlock land here through sync as a single batched
		// block-editor update. Without the apply-landing check the
		// removal-detection branch would re-insert the block and tag
		// it as a fresh pending-remove — which then bounces back
		// through sync, undoing the apply on the accepting client a
		// moment after they clicked.
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const comments: Record< number, any > = {};
		const { registry, getOverlay } = setup( {
			initialBlocks: [ a, b ],
			comments,
		} );

		// First, this client creates the pending-remove suggestion
		// (just like the suggester would).
		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( b.clientId );
		} );
		await flushSubscribers();
		await linkNote( registry, b.clientId, 4 );

		expect(
			blockMarkerOf( attributesOf( registry, b.clientId ) )?.type
		).toBe( 'pending-remove' );

		// The accepting client resolved the note before removing the
		// block, and the note reached this client through sync.
		comments[ 4 ] = appliedRemovalNote( 4, b.clientId );

		// Simulate the apply landing: marker-clear + removeBlock
		// batched into a single store update (matching how YJS
		// applies multi-op transactions on a peer client).
		await act( async () => {
			registry.batch( () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( b.clientId, { metadata: {} } );
				registry.dispatch( blockEditorStore ).removeBlock( b.clientId );
			} );
		} );
		await flushSubscribers();

		// The block must stay removed — the interceptor adopts the
		// apply landing rather than re-inserting and re-tagging.
		const liveBlocks = registry.select( blockEditorStore ).getBlocks();
		expect( liveBlocks ).toHaveLength( 1 );
		expect( liveBlocks[ 0 ].clientId ).toBe( a.clientId );

		// The orphan overlay entry is cleaned up by the PRUNE_ORPHANS
		// effect once the block leaves the live tree.
		expect( markerOf( registry, b.clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, b.clientId ) ).toBeUndefined();
	} );

	it( 'adopts a local apply of a pending removal made while suggesting', async () => {
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const comments: Record< number, any > = {};
		const { registry, getOverlay } = setup( {
			initialBlocks: [ a, b ],
			comments,
		} );
		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( b.clientId );
		} );
		await flushSubscribers();
		await linkNote( registry, b.clientId, 6 );

		// The provider's apply: persist the decision, clear the marker
		// (keeping the note link), then remove the block, unbatched.
		comments[ 6 ] = appliedRemovalNote( 6, b.clientId );
		await act( async () => {
			const { suggestion, ...metadata } = attributesOf(
				registry,
				b.clientId
			).metadata;
			getOverlay().requestInterceptorBypass( b.clientId );
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( b.clientId, { metadata } );
			getOverlay().requestInterceptorBypass( b.clientId );
			registry.dispatch( blockEditorStore ).removeBlock( b.clientId );
		} );
		await flushSubscribers();

		expect( registry.select( blockEditorStore ).getBlockOrder() ).toEqual( [
			a.clientId,
		] );
	} );

	it( 'keeps the block when a pending removal is deleted again', async () => {
		// A second delete of the struck-through block is an ordinary user
		// removal, not a review decision. Only a resolved note may let the
		// block go.
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const { registry } = setup( { initialBlocks: [ a, b ] } );

		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( b.clientId );
		} );
		await flushSubscribers();
		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( b.clientId );
		} );
		await flushSubscribers();

		expect(
			blockMarkerOf( attributesOf( registry, b.clientId ) )?.type
		).toBe( 'pending-remove' );
		expect( registry.select( blockEditorStore ).getBlockOrder() ).toEqual( [
			a.clientId,
			b.clientId,
		] );
	} );

	it( 'proposes the removal of a moved block from where the move started', async () => {
		/*
		 * The block can carry one structural suggestion, so the removal
		 * replaces the move. Left at the move's destination, a rejected
		 * removal would keep the block there as though the move had been
		 * accepted.
		 */
		const a = createBlock( TEST_BLOCK_NAME, {
			content: 'A',
			metadata: {
				suggestion: {
					type: 'pending-move',
					authorId: null,
					fromAnchorClientId: null,
					fromParentClientId: null,
					fromIndex: 0,
					crossedParents: false,
					after: { content: 'A2' },
				},
			},
		} );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const { registry, getOverlay } = setup( { initialBlocks: [ b, a ] } );

		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( a.clientId );
		} );
		await flushSubscribers();

		expect( registry.select( blockEditorStore ).getBlockOrder() ).toEqual( [
			a.clientId,
			b.clientId,
		] );
		expect( markerOf( registry, a.clientId ) ).toEqual( {
			type: 'pending-remove',
			authorId: null,
			after: { content: 'A2' },
		} );
		expect( captureOf( getOverlay, a.clientId ) ).toMatchObject( {
			type: 'block-remove',
			clientId: a.clientId,
		} );
	} );

	it( 'withdraws the note of a move a removal replaces', async () => {
		/*
		 * The collector only trashes a note it has seen anchored. A delete
		 * right after the move saved can beat the notes list, and the
		 * move's note would then outlive the move it proposed.
		 */
		const a = createBlock( TEST_BLOCK_NAME, {
			content: 'A',
			metadata: {
				noteId: [ 12 ],
				suggestion: {
					type: 'pending-move',
					authorId: null,
					fromAnchorClientId: null,
					fromParentClientId: null,
					fromIndex: 0,
					crossedParents: false,
					commentId: 12,
				},
			},
		} );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const { registry } = setup( { initialBlocks: [ b, a ] } );

		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( a.clientId );
		} );
		await flushSubscribers();

		expect( markerOf( registry, a.clientId )?.type ).toBe(
			'pending-remove'
		);
		expect( takeWithdrawnAnchor( registry, 12 ) ).toBe( true );
	} );

	it( 'adopts the removal once the linked note records the removal as applied', async () => {
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const comments: Record< number, any > = {};
		const { registry } = setup( { initialBlocks: [ a, b ], comments } );

		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( b.clientId );
		} );
		await flushSubscribers();
		await linkNote( registry, b.clientId, 5 );

		// A reviewer applied it: the note is resolved before the block goes.
		comments[ 5 ] = appliedRemovalNote( 5, b.clientId );
		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( b.clientId );
		} );
		await flushSubscribers();

		expect( registry.select( blockEditorStore ).getBlockOrder() ).toEqual( [
			a.clientId,
		] );
	} );

	it( 're-inserts only the top-level removed block when a parent and its child are removed together', async () => {
		// `removeBlock` on a parent removes the whole subtree atomically.
		// We must re-insert just the parent — its child rides along.
		// Re-inserting both would duplicate the child.
		const parent = createBlock( TEST_BLOCK_NAME, { content: 'Parent' }, [
			createBlock( TEST_BLOCK_NAME, { content: 'Child' } ),
		] );
		const { registry } = setup( { initialBlocks: [ parent ] } );

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.removeBlock( parent.clientId );
		} );
		await flushSubscribers();

		const liveBlocks = registry.select( blockEditorStore ).getBlocks();
		expect( liveBlocks ).toHaveLength( 1 );
		expect( liveBlocks[ 0 ].clientId ).toBe( parent.clientId );
		expect( liveBlocks[ 0 ].innerBlocks ).toHaveLength( 1 );
		expect( liveBlocks[ 0 ].innerBlocks[ 0 ].attributes?.content ).toBe(
			'Child'
		);
		expect( blockMarkerOf( liveBlocks[ 0 ].attributes )?.type ).toBe(
			'pending-remove'
		);
	} );

	it( 'tags a newly-inserted block with metadata.suggestion = pending-insert and writes a block-insert-after op', async () => {
		// Inserting a block in Suggest mode now flows through the apply-
		// and-tag pipeline: the block stays at its inserted position; the
		// marker drives the dimmed visual treatment; auto-save persists
		// the structural op as a `block-insert-after` comment. Apply
		// later just clears the marker, Reject runs `removeBlock` to
		// undo.
		const { registry, clientId, getOverlay } = setup();

		const inserted = createBlock( TEST_BLOCK_NAME, { content: 'New' } );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( inserted, 1, undefined, false );
		} );
		await flushSubscribers();

		const liveBlocks = registry.select( blockEditorStore ).getBlocks();
		expect( liveBlocks ).toHaveLength( 2 );
		const newBlock = liveBlocks[ 1 ];
		expect( newBlock.clientId ).toBe( inserted.clientId );
		expect( newBlock.attributes?.metadata?.suggestion ).toEqual( {
			type: 'pending-insert',
			authorId: null,
		} );

		expect( captureOf( getOverlay, inserted.clientId ) ).toMatchObject( {
			type: 'block-insert-after',
			clientId: inserted.clientId,
			blockName: TEST_BLOCK_NAME,
			anchorClientId: clientId,
			parentClientId: null,
		} );
	} );

	it( 'links the two halves of a block-switcher transform with a shared group id', async () => {
		// A transform dispatches `replaceBlocks`: the old block disappears
		// and a new one appears in the same store update. Diffed
		// independently that is a removal suggestion plus an insertion
		// suggestion, and resolving one without the other leaves either a
		// duplicate block or a hole. Both halves must carry one group id.
		const original = createBlock( TEST_BLOCK_NAME, { content: 'Before' } );
		const { registry, getOverlay } = setup( {
			initialBlocks: [ original ],
		} );

		const replacement = createBlock( TEST_BLOCK_NAME, {
			content: 'After',
		} );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.replaceBlocks( original.clientId, replacement );
		} );
		await flushSubscribers();

		const select: any = registry.select( blockEditorStore );
		const removedMarker = select.getBlockAttributes( original.clientId )
			?.metadata?.suggestion;
		const insertedMarker = select.getBlockAttributes( replacement.clientId )
			?.metadata?.suggestion;

		expect( removedMarker?.type ).toBe( 'pending-remove' );
		expect( insertedMarker?.type ).toBe( 'pending-insert' );
		expect( insertedMarker?.groupId ).toEqual( expect.any( String ) );
		expect( removedMarker?.groupId ).toBe( insertedMarker?.groupId );

		// The persisted ops carry the same id, so the linkage survives a
		// reload where every captured clientId is stale.
		expect( captureOf( getOverlay, original.clientId ) ).toMatchObject( {
			type: 'block-remove',
			groupId: removedMarker.groupId,
		} );
		expect( captureOf( getOverlay, replacement.clientId ) ).toMatchObject( {
			type: 'block-insert-after',
			groupId: removedMarker.groupId,
		} );
	} );

	it( 'groups the rewritten block of a deletion across blocks with the removed ones', async () => {
		// Deleting from inside one block to inside a later one rewrites
		// the first with the end of the last and removes the rest, in one
		// store update. Accepting the removals alone would lose that end.
		const first = createBlock( TEST_BLOCK_NAME, { content: 'First one' } );
		const second = createBlock( TEST_BLOCK_NAME, { content: 'Second' } );
		const third = createBlock( TEST_BLOCK_NAME, { content: 'Third one' } );
		const { registry, getOverlay } = setup( {
			initialBlocks: [ first, second, third ],
		} );

		await act( async () => {
			registry.batch( () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( first.clientId, {
						content: 'First one, then some',
					} );
				registry
					.dispatch( blockEditorStore )
					.removeBlocks( [ second.clientId, third.clientId ], false );
			} );
		} );
		await flushSubscribers();

		const rewritten = blockMarkerOf(
			attributesOf( registry, first.clientId )
		);
		expect( rewritten?.type ).toBe( 'pending-attributes' );
		expect( rewritten?.groupId ).toEqual( expect.any( String ) );
		for ( const removed of [ second, third ] ) {
			expect(
				blockMarkerOf( attributesOf( registry, removed.clientId ) )
			).toMatchObject( {
				type: 'pending-remove',
				groupId: rewritten?.groupId,
			} );
			expect( captureOf( getOverlay, removed.clientId ) ).toMatchObject( {
				type: 'block-remove',
				groupId: rewritten?.groupId,
			} );
		}
	} );

	it( 'leaves a proposal with no removal beside it ungrouped', async () => {
		const first = createBlock( TEST_BLOCK_NAME, { content: 'First one' } );
		const { registry } = setup( { initialBlocks: [ first ] } );

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( first.clientId, {
					content: 'First one, then some',
				} );
		} );
		await flushSubscribers();

		const marker = blockMarkerOf(
			attributesOf( registry, first.clientId )
		);
		expect( marker?.type ).toBe( 'pending-attributes' );
		expect( marker?.groupId ).toBeUndefined();
	} );

	it( 'leaves a plain insertion ungrouped', async () => {
		// Only a fire that holds BOTH halves is a replacement. Inserting a
		// block on its own must stay a standalone suggestion, or an
		// unrelated note would be dragged into its decision.
		const { registry } = setup();

		const inserted = createBlock( TEST_BLOCK_NAME, { content: 'New' } );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( inserted, 1, undefined, false );
		} );
		await flushSubscribers();

		expect(
			blockMarkerOf( attributesOf( registry, inserted.clientId ) )
				?.groupId
		).toBeUndefined();
	} );

	it( 'adopts a resetBlocks as the new baseline instead of capturing it', async () => {
		// A `resetBlocks` is content handed down by the controlling entity —
		// the sync manager applying another session's changes, a revision
		// restore, a refetch. Every block in it carries a fresh clientId, so
		// without the external-reset check the interceptor read the arriving
		// document as a page of insertions and the outgoing one as a page of
		// removals, doubling the post in the canvas and opening a note per
		// block (issue #73411, finding F-21).
		const { registry, getOverlay } = setup();

		const incoming = [
			createBlock( TEST_BLOCK_NAME, { content: 'Hello' } ),
			createBlock( TEST_BLOCK_NAME, { content: 'From the server' } ),
		];
		await act( async () => {
			registry.dispatch( blockEditorStore ).resetBlocks( incoming );
		} );
		await flushSubscribers();

		const liveBlocks = registry.select( blockEditorStore ).getBlocks();
		expect( liveBlocks.map( ( block: any ) => block.clientId ) ).toEqual(
			incoming.map( ( block ) => block.clientId )
		);
		expect(
			liveBlocks.map(
				( block: any ) => block.attributes?.metadata?.suggestion
			)
		).toEqual( [ undefined, undefined ] );
		expect( getOverlay().getStructuralCaptures().size ).toBe( 0 );
	} );

	it( 'still captures an edit made after a resetBlocks', async () => {
		// The adoption above must re-seed the baseline, not switch capture
		// off: the next real edit — on a block that only exists because of
		// the reset — is still a suggestion.
		const { registry } = setup();

		const incoming = [
			createBlock( TEST_BLOCK_NAME, { content: 'From the server' } ),
		];
		await act( async () => {
			registry.dispatch( blockEditorStore ).resetBlocks( incoming );
		} );
		await flushSubscribers();

		const incomingClientId = incoming[ 0 ].clientId;
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( incomingClientId, {
					content: 'Edited',
				} );
		} );
		await flushSubscribers();

		// Reverted on the live block, captured in the overlay — the ordinary
		// attribute-suggestion path.
		expect( attributesOf( registry, incomingClientId )?.content ).toBe(
			'From the server'
		);
		expect( proposalOf( registry, incomingClientId )?.content ).toBe(
			'Edited'
		);
	} );

	it( 'does not leave an undo adoption token armed after a resetBlocks', async () => {
		// An undo/redo IS a `resetBlocks` in the post editor: the guard arms
		// an adoption token, core-data reverts the `blocks` edit, and
		// `useBlockSync` hands the result down. The external-reset branch
		// adopts that landing, so it must also spend the token — a token left
		// armed stays live for a second, and the user's very next keystroke
		// would spend it and be adopted as baseline rather than captured.
		const { registry, getOverlay } = setup();

		await act( async () => {
			getOverlay().armUndoRedoAdoption();
		} );

		const incoming = [
			createBlock( TEST_BLOCK_NAME, { content: 'Undone' } ),
		];
		await act( async () => {
			registry.dispatch( blockEditorStore ).resetBlocks( incoming );
		} );
		await flushSubscribers();

		// The keystroke that follows the undo is an ordinary suggestion.
		const incomingClientId = incoming[ 0 ].clientId;
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( incomingClientId, {
					content: 'Undone and typed',
				} );
		} );
		await flushSubscribers();

		expect( attributesOf( registry, incomingClientId )?.content ).toBe(
			'Undone'
		);
		expect( proposalOf( registry, incomingClientId )?.content ).toBe(
			'Undone and typed'
		);
	} );

	it( 'defers an empty default block, then registers a single insertion once it gains content', async () => {
		// Regression: typing into a freshly-appended empty paragraph must
		// produce ONE suggestion (the block insertion, content included) —
		// not an "Insert block" suggestion plus a separate content one. The
		// first content write lands on the real block (the overlay HOC and
		// the inline keyboards consult `isDeferredInsertion` to fall
		// through), and the interceptor registers the insertion from it.
		// The empty-placeholder deferral only applies to the DEFAULT block
		// type (an unmodified default block is what the appender inserts).
		setDefaultBlockName( TEST_BLOCK_NAME );
		const { registry, getOverlay } = setup();

		const inserted = createBlock( TEST_BLOCK_NAME );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( inserted, 1, undefined, false );
		} );
		await flushSubscribers();

		// Still empty: not a suggestion yet, but published as deferred.
		let attributes = attributesOf( registry, inserted.clientId );
		expect( attributes?.metadata?.suggestion ).toBeUndefined();
		expect( markerOf( registry, inserted.clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, inserted.clientId ) ).toBeUndefined();
		expect( getOverlay().isDeferredInsertion( inserted.clientId ) ).toBe(
			true
		);

		// First content write (what native typing lands via write-through).
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( inserted.clientId, {
					content: 'Typed',
				} );
		} );
		await flushSubscribers();

		attributes = attributesOf( registry, inserted.clientId );
		// The content stays on the live block — no overlay divert, no revert.
		expect( attributes?.content ).toBe( 'Typed' );
		expect( attributes?.metadata?.suggestion ).toEqual( {
			type: 'pending-insert',
			authorId: null,
		} );
		expect( captureOf( getOverlay, inserted.clientId ) ).toMatchObject( {
			type: 'block-insert-after',
			clientId: inserted.clientId,
			blockName: TEST_BLOCK_NAME,
		} );
		expect(
			proposalOf( registry, inserted.clientId )?.content
		).toBeUndefined();
		expect( getOverlay().isDeferredInsertion( inserted.clientId ) ).toBe(
			false
		);
	} );

	it( 'adopts follow-up edits on a pending-insert block instead of reverting them into a proposal', async () => {
		// Continued typing inside a block that IS the insertion suggestion
		// grows the insertion; it must not be reverted to the registration
		// snapshot nor surface as a second (attribute/content) suggestion.
		// The empty-placeholder deferral only applies to the DEFAULT block
		// type (an unmodified default block is what the appender inserts).
		setDefaultBlockName( TEST_BLOCK_NAME );
		const { registry, getOverlay } = setup();

		const inserted = createBlock( TEST_BLOCK_NAME, { content: 'New' } );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( inserted, 1, undefined, false );
		} );
		await flushSubscribers();

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( inserted.clientId, {
					content: 'New words',
				} );
		} );
		await flushSubscribers();

		const attributes = attributesOf( registry, inserted.clientId );
		expect( attributes?.content ).toBe( 'New words' );
		expect( blockMarkerOf( attributes )?.type ).toBe( 'pending-insert' );
		expect( captureOf( getOverlay, inserted.clientId )?.type ).toBe(
			'block-insert-after'
		);
		expect(
			proposalOf( registry, inserted.clientId )?.content
		).toBeUndefined();
	} );

	it( 'forgets a deferred empty block that is deleted before gaining content (no pending-remove)', async () => {
		// Deleting an empty just-appended paragraph is not a removal
		// suggestion — the block was never registered as an insertion, so
		// the interceptor must not re-insert it with a pending-remove tag.
		// The empty-placeholder deferral only applies to the DEFAULT block
		// type (an unmodified default block is what the appender inserts).
		setDefaultBlockName( TEST_BLOCK_NAME );
		const { registry, getOverlay } = setup();

		const inserted = createBlock( TEST_BLOCK_NAME );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( inserted, 1, undefined, false );
		} );
		await flushSubscribers();

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.removeBlock( inserted.clientId );
		} );
		await flushSubscribers();

		const liveBlocks = registry.select( blockEditorStore ).getBlocks();
		expect( liveBlocks ).toHaveLength( 1 );
		expect(
			liveBlocks.some(
				( block: any ) => block.clientId === inserted.clientId
			)
		).toBe( false );
		expect( markerOf( registry, inserted.clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, inserted.clientId ) ).toBeUndefined();
		expect( getOverlay().isDeferredInsertion( inserted.clientId ) ).toBe(
			false
		);
	} );

	it( 'adopts a removal that arrives bundled with its marker-clear (reject of pending-insert via sync)', async () => {
		// Regression: rejecting a pending-insert suggestion on
		// another client dispatches `removeBlock` (the rejection
		// undoes the insert). When that arrives here via sync,
		// batched with the corresponding marker-clear, the
		// disappearing block carries `metadata.suggestion.type ===
		// 'pending-insert'` in the previous-tick tree. The
		// interceptor must adopt that as the reject landing instead
		// of re-inserting the block and re-tagging it as a fresh
		// pending-remove — otherwise the rejected paragraph reappears
		// on the suggester's screen a moment later via the bounced
		// re-insert.
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const inserted = createBlock( TEST_BLOCK_NAME, { content: 'New' } );
		const { registry, getOverlay } = setup( { initialBlocks: [ a ] } );

		// First, this client creates the pending-insert suggestion.
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( inserted, 1, undefined, false );
		} );
		await flushSubscribers();

		expect(
			blockMarkerOf( attributesOf( registry, inserted.clientId ) )?.type
		).toBe( 'pending-insert' );

		// Simulate the reject landing: marker-clear + removeBlock
		// batched into a single store update.
		await act( async () => {
			registry.batch( () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( inserted.clientId, {
						metadata: {},
					} );
				registry
					.dispatch( blockEditorStore )
					.removeBlock( inserted.clientId );
			} );
		} );
		await flushSubscribers();

		// The block must stay removed — the interceptor adopts the
		// reject landing rather than re-inserting and re-tagging.
		const liveBlocks = registry.select( blockEditorStore ).getBlocks();
		expect( liveBlocks ).toHaveLength( 1 );
		expect( liveBlocks[ 0 ].clientId ).toBe( a.clientId );
		expect( markerOf( registry, inserted.clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, inserted.clientId ) ).toBeUndefined();
	} );

	it( 'records a null anchor when the inserted block lands at index 0 (no previous sibling)', async () => {
		const { registry, getOverlay } = setup();

		const inserted = createBlock( TEST_BLOCK_NAME, { content: 'First' } );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( inserted, 0, undefined, false );
		} );
		await flushSubscribers();

		const liveBlocks = registry.select( blockEditorStore ).getBlocks();
		expect( liveBlocks[ 0 ].clientId ).toBe( inserted.clientId );
		expect( blockMarkerOf( liveBlocks[ 0 ].attributes )?.type ).toBe(
			'pending-insert'
		);
		expect( captureOf( getOverlay, inserted.clientId ) ).toMatchObject( {
			type: 'block-insert-after',
			anchorClientId: null,
			parentClientId: null,
		} );
	} );

	it( 'tags a moved block with metadata.suggestion = pending-move and writes a block-move op', async () => {
		// Move a block from index 1 to index 3 in a 4-block tree. The
		// moved block carries a pending-move marker with from-position
		// context; the side-effect siblings (whose indices shifted to
		// fill the gap) are NOT tagged thanks to the LCS heuristic.
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const c = createBlock( TEST_BLOCK_NAME, { content: 'C' } );
		const d = createBlock( TEST_BLOCK_NAME, { content: 'D' } );
		const { registry, getOverlay } = setup( {
			initialBlocks: [ a, b, c, d ],
		} );

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.moveBlockToPosition( b.clientId, '', '', 3 );
		} );
		await flushSubscribers();

		const liveBlocks = registry.select( blockEditorStore ).getBlocks();
		expect(
			liveBlocks.map( ( bl: any ) => bl.attributes?.content )
		).toEqual( [ 'A', 'C', 'D', 'B' ] );
		expect(
			blockMarkerOf(
				liveBlocks.find( ( bl: any ) => bl.clientId === b.clientId )
					?.attributes
			)?.type
		).toBe( 'pending-move' );

		// Side-effect siblings: NOT tagged.
		const sideEffectBlocks = liveBlocks.filter(
			( bl: any ) => bl.clientId !== b.clientId
		);
		for ( const bl of sideEffectBlocks ) {
			expect( bl.attributes?.metadata?.suggestion ).toBeUndefined();
		}

		expect( captureOf( getOverlay, b.clientId ) ).toMatchObject( {
			type: 'block-move',
			clientId: b.clientId,
			fromAnchorClientId: a.clientId,
			fromParentClientId: null,
			toAnchorClientId: d.clientId,
			toParentClientId: null,
		} );
	} );

	it( 'keeps a moved pending insertion a pending insertion', async () => {
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const { registry, getOverlay } = setup( { initialBlocks: [ a, b ] } );

		const inserted = createBlock( TEST_BLOCK_NAME, { content: 'New' } );
		await act( async () => {
			registry.dispatch( blockEditorStore ).insertBlock( inserted, 2 );
		} );
		await flushSubscribers();
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.moveBlockToPosition( inserted.clientId, '', '', 0 );
		} );
		await flushSubscribers();

		expect( registry.select( blockEditorStore ).getBlockOrder() ).toEqual( [
			inserted.clientId,
			a.clientId,
			b.clientId,
		] );
		expect(
			blockMarkerOf( attributesOf( registry, inserted.clientId ) )?.type
		).toBe( 'pending-insert' );
		expect( captureOf( getOverlay, inserted.clientId ) ).toMatchObject( {
			type: 'block-insert-after',
			anchorClientId: null,
			parentClientId: null,
		} );
	} );

	it( 'keeps the replacement group id when a moved insertion is re-anchored', async () => {
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const inserted = createBlock( TEST_BLOCK_NAME, {
			content: 'New',
			metadata: {
				suggestion: {
					type: 'pending-insert',
					authorId: null,
					groupId: 'g-1',
				},
			},
		} );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const { registry, getOverlay } = setup( {
			initialBlocks: [ a, b, inserted ],
		} );

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.moveBlockToPosition( inserted.clientId, '', '', 0 );
		} );
		await flushSubscribers();

		expect( captureOf( getOverlay, inserted.clientId ) ).toMatchObject( {
			type: 'block-insert-after',
			groupId: 'g-1',
		} );
	} );

	it( 'tags a child moved out of a pending insertion as its own insertion', async () => {
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const { registry } = setup( { initialBlocks: [ a ] } );

		const child = createBlock( TEST_BLOCK_NAME, { content: 'Child' } );
		const group = createBlock( TEST_BLOCK_NAME, { content: 'Group' }, [
			child,
		] );
		await act( async () => {
			registry.dispatch( blockEditorStore ).insertBlock( group, 1 );
		} );
		await flushSubscribers();
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.moveBlockToPosition( child.clientId, group.clientId, '', 0 );
		} );
		await flushSubscribers();

		expect(
			blockMarkerOf( attributesOf( registry, child.clientId ) )?.type
		).toBe( 'pending-insert' );
	} );

	async function insertPendingGroup( registry: any, index: number ) {
		const child = createBlock( TEST_BLOCK_NAME, { content: 'Child' } );
		const group = createBlock( TEST_BLOCK_NAME, { content: 'Group' }, [
			child,
		] );
		await act( async () => {
			registry.dispatch( blockEditorStore ).insertBlock( group, index );
			// What the Group's inner block list registers in the editor;
			// without it the store refuses to insert into the Group.
			registry
				.dispatch( blockEditorStore )
				.updateBlockListSettings( group.clientId, {} );
		} );
		await flushSubscribers();
		return { group, child };
	}

	it( 'lets a deleted child of a pending insertion stay deleted', async () => {
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const { registry, getOverlay } = setup( { initialBlocks: [ a ] } );
		const { group, child } = await insertPendingGroup( registry, 1 );

		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( child.clientId );
		} );
		await flushSubscribers();

		expect(
			registry.select( blockEditorStore ).getBlockOrder( group.clientId )
		).toEqual( [] );
		expect( markerOf( registry, child.clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, child.clientId ) ).toBeUndefined();
	} );

	it( 'does not restore the children of a removed pending insertion', async () => {
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const { registry } = setup( { initialBlocks: [ a ] } );
		const { group, child } = await insertPendingGroup( registry, 1 );

		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( group.clientId );
		} );
		await flushSubscribers();

		const blockEditor = registry.select( blockEditorStore );
		expect( blockEditor.getClientIdsWithDescendants() ).toEqual( [
			a.clientId,
		] );
		expect( blockEditor.getBlock( child.clientId ) ).toBeNull();
	} );

	it( 'adopts a block added inside a pending insertion as part of it', async () => {
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const { registry, getOverlay } = setup( { initialBlocks: [ a ] } );
		const { group } = await insertPendingGroup( registry, 1 );

		const added = createBlock( TEST_BLOCK_NAME, { content: 'Added' } );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( added, 1, group.clientId );
		} );
		await flushSubscribers();

		expect(
			attributesOf( registry, added.clientId )?.metadata?.suggestion
		).toBeUndefined();
		expect( markerOf( registry, added.clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, added.clientId ) ).toBeUndefined();
	} );

	it( 'adopts an empty child of a pending insertion instead of deferring it', async () => {
		setDefaultBlockName( TEST_BLOCK_NAME );
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const { registry, getOverlay } = setup( { initialBlocks: [ a ] } );
		const { group } = await insertPendingGroup( registry, 1 );

		const empty = createBlock( TEST_BLOCK_NAME );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( empty, 1, group.clientId );
		} );
		await flushSubscribers();
		expect( getOverlay().isDeferredInsertion( empty.clientId ) ).toBe(
			false
		);

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( empty.clientId, { content: 'Typed' } );
		} );
		await flushSubscribers();

		const attributes = attributesOf( registry, empty.clientId );
		expect( attributes?.content ).toBe( 'Typed' );
		expect( attributes?.metadata?.suggestion ).toBeUndefined();
	} );

	it( 'moves an existing block back out of a pending insertion', async () => {
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const { registry, getOverlay } = setup( { initialBlocks: [ a, b ] } );
		const { group, child } = await insertPendingGroup( registry, 2 );

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.moveBlockToPosition( a.clientId, '', group.clientId, 0 );
		} );
		await flushSubscribers();

		const blockEditor = registry.select( blockEditorStore );
		// Inside the insertion it would be hidden on the front end and
		// deleted along with the Group if the insertion were rejected.
		expect( blockEditor.getBlockOrder() ).toEqual( [
			a.clientId,
			b.clientId,
			group.clientId,
		] );
		expect( blockEditor.getBlockOrder( group.clientId ) ).toEqual( [
			child.clientId,
		] );
		expect(
			blockEditor.getBlockAttributes( a.clientId )?.metadata?.suggestion
		).toBeUndefined();
		expect( markerOf( registry, a.clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, a.clientId ) ).toBeUndefined();
		expect( registry.select( noticesStore ).getNotices() ).toEqual(
			expect.arrayContaining( [
				expect.objectContaining( {
					id: 'suggestion-move-into-insertion',
				} ),
			] )
		);
	} );

	it( 'preserves the ORIGINAL from-position when a pending-move block is moved again', async () => {
		// Reject must restore the true baseline. If a second move
		// overwrote the marker with the intermediate position, rejecting
		// the suggestion would "restore" the block to a spot it only ever
		// occupied as a pending suggestion.
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const c = createBlock( TEST_BLOCK_NAME, { content: 'C' } );
		const d = createBlock( TEST_BLOCK_NAME, { content: 'D' } );
		const { registry, getOverlay } = setup( {
			initialBlocks: [ a, b, c, d ],
		} );

		// First move: B from index 1 to index 3.
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.moveBlockToPosition( b.clientId, '', '', 3 );
		} );
		await flushSubscribers();

		// Second move: B from index 3 back up to index 2.
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.moveBlockToPosition( b.clientId, '', '', 2 );
		} );
		await flushSubscribers();

		const marker = attributesOf( registry, b.clientId )?.metadata
			?.suggestion;
		expect( marker ).toMatchObject( {
			type: 'pending-move',
			// The baseline position from BEFORE the first move — not the
			// intermediate index 3.
			fromIndex: 1,
			fromAnchorClientId: a.clientId,
			fromParentClientId: null,
		} );

		expect( captureOf( getOverlay, b.clientId ) ).toMatchObject( {
			type: 'block-move',
			clientId: b.clientId,
			fromIndex: 1,
			fromAnchorClientId: a.clientId,
			fromParentClientId: null,
		} );
	} );

	it( 'attributes an ambiguous adjacent swap to the selected (moved) block', async () => {
		// Moving B above A produces the same order as moving A below B, so
		// order-diffing alone can tag the wrong block. The user's move keeps
		// B selected — the marker must land on B, with A left untouched.
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const c = createBlock( TEST_BLOCK_NAME, { content: 'C' } );
		const { registry, getOverlay } = setup( {
			initialBlocks: [ a, b, c ],
		} );

		await act( async () => {
			registry.dispatch( blockEditorStore ).selectBlock( b.clientId );
			registry
				.dispatch( blockEditorStore )
				.moveBlocksUp( [ b.clientId ], '' );
		} );
		await flushSubscribers();

		const liveBlocks = registry.select( blockEditorStore ).getBlocks();
		expect(
			liveBlocks.map( ( bl: any ) => bl.attributes?.content )
		).toEqual( [ 'B', 'A', 'C' ] );

		// The marker sits on the moved block, recording its true origin.
		expect(
			liveBlocks.find( ( bl: any ) => bl.clientId === b.clientId )
				?.attributes?.metadata?.suggestion
		).toMatchObject( {
			type: 'pending-move',
			fromIndex: 1,
			fromAnchorClientId: a.clientId,
		} );
		// The block it swapped past is NOT tagged.
		expect(
			liveBlocks.find( ( bl: any ) => bl.clientId === a.clientId )
				?.attributes?.metadata?.suggestion
		).toBeUndefined();

		expect( markerOf( registry, a.clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, a.clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, b.clientId ) ).toMatchObject( {
			type: 'block-move',
			clientId: b.clientId,
			fromIndex: 1,
		} );
	} );

	it( 'keeps a single pending-move entry when the selected block is nudged twice', async () => {
		// Two "Move up" clicks on the same block are one logical suggestion:
		// each hop must update the same marker and overlay entry, not tag a
		// different displaced sibling per hop.
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const c = createBlock( TEST_BLOCK_NAME, { content: 'C' } );
		const d = createBlock( TEST_BLOCK_NAME, { content: 'D' } );
		const { registry, getOverlay } = setup( {
			initialBlocks: [ a, b, c, d ],
		} );

		await act( async () => {
			registry.dispatch( blockEditorStore ).selectBlock( c.clientId );
			registry
				.dispatch( blockEditorStore )
				.moveBlocksUp( [ c.clientId ], '' );
		} );
		await flushSubscribers();
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.moveBlocksUp( [ c.clientId ], '' );
		} );
		await flushSubscribers();

		const liveBlocks = registry.select( blockEditorStore ).getBlocks();
		expect(
			liveBlocks.map( ( bl: any ) => bl.attributes?.content )
		).toEqual( [ 'C', 'A', 'B', 'D' ] );

		// Exactly one block is tagged — the one the user moved — and its
		// marker still points at the true origin (index 2).
		const tagged = liveBlocks.filter(
			( bl: any ) =>
				bl.attributes?.metadata?.suggestion?.type === 'pending-move'
		);
		expect( tagged ).toHaveLength( 1 );
		expect( tagged[ 0 ].clientId ).toBe( c.clientId );
		expect( blockMarkerOf( tagged[ 0 ].attributes ) ).toMatchObject( {
			fromIndex: 2,
			fromAnchorClientId: b.clientId,
		} );

		// Only the moved block has an overlay entry to auto-save.
		expect( markerOf( registry, a.clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, a.clientId ) ).toBeUndefined();
		expect( markerOf( registry, b.clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, b.clientId ) ).toBeUndefined();
		expect( captureOf( getOverlay, c.clientId ) ).toMatchObject( {
			type: 'block-move',
			clientId: c.clientId,
			fromIndex: 2,
			fromAnchorClientId: b.clientId,
		} );
	} );

	it( 'adopts a batched marker-clear + restore move as a reject landing', async () => {
		// Rejecting a pending move clears the marker and restores the block
		// to its origin in one batched update (the provider does this
		// locally; a remote reject arrives through sync in the same shape).
		// The interceptor must adopt that reorder — re-capturing it would
		// spawn a phantom move suggestion right after the reject.
		const a = createBlock( TEST_BLOCK_NAME, { content: 'A' } );
		const b = createBlock( TEST_BLOCK_NAME, { content: 'B' } );
		const c = createBlock( TEST_BLOCK_NAME, { content: 'C' } );
		const { registry } = setup( { initialBlocks: [ a, b, c ] } );

		// The user's move: B up, tagged pending-move.
		await act( async () => {
			registry.dispatch( blockEditorStore ).selectBlock( b.clientId );
			registry
				.dispatch( blockEditorStore )
				.moveBlocksUp( [ b.clientId ], '' );
		} );
		await flushSubscribers();
		expect(
			blockMarkerOf( attributesOf( registry, b.clientId ) )?.type
		).toBe( 'pending-move' );

		// The reject landing: marker-clear + restoring move in one batch.
		await act( async () => {
			registry.batch( () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( b.clientId, { metadata: {} } );
				registry
					.dispatch( blockEditorStore )
					.moveBlockToPosition( b.clientId, '', '', 1 );
			} );
		} );
		await flushSubscribers();

		// Order is restored and NOTHING is re-tagged.
		const liveBlocks = registry.select( blockEditorStore ).getBlocks();
		expect(
			liveBlocks.map( ( bl: any ) => bl.attributes?.content )
		).toEqual( [ 'A', 'B', 'C' ] );
		for ( const bl of liveBlocks ) {
			expect( bl.attributes?.metadata?.suggestion ).toBeUndefined();
		}
	} );

	it( 'tags only the top-level new block when an inserted subtree contains nested children', async () => {
		// A Group block with a child paragraph dispatches both as new in
		// the same tick. The interceptor must tag only the top-level
		// Group as pending-insert; the child rides along inside the
		// captured snapshot.
		const { registry } = setup();

		const child = createBlock( TEST_BLOCK_NAME, { content: 'Child' } );
		const parent = createBlock( TEST_BLOCK_NAME, { content: 'Parent' }, [
			child,
		] );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( parent, 1, undefined, false );
		} );
		await flushSubscribers();

		const insertedRoot = registry
			.select( blockEditorStore )
			.getBlock( parent.clientId );
		expect( blockMarkerOf( insertedRoot?.attributes )?.type ).toBe(
			'pending-insert'
		);
		const insertedChild = registry
			.select( blockEditorStore )
			.getBlock( child.clientId );
		// Child must NOT be tagged — its parent's marker covers the whole
		// subtree.
		expect(
			insertedChild?.attributes?.metadata?.suggestion
		).toBeUndefined();
	} );

	it( 'marks the attribute revert as non-persistent so it creates no undo level', async () => {
		// Without the mark, Ctrl+Z after an intercepted edit would undo the
		// REVERT — re-applying the suggested change to the real content.
		const { registry, clientId } = setup();

		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, { content: 'Edited' } );
		} );
		await flushSubscribers();

		// Sanity: the interceptor reverted the store to the baseline.
		expect( attributesOf( registry, clientId )?.content ).toBe( 'Hello' );
		// The revert was the last block change and must not be persistent —
		// the editor's undo machinery only cuts an undo level for persistent
		// changes.
		expect(
			registry.select( blockEditorStore ).isLastBlockChangePersistent()
		).toBe( false );
	} );

	it( 'marks the pending-remove re-insert and marker write as non-persistent', async () => {
		const { registry, clientId } = setup();

		await act( async () => {
			registry.dispatch( blockEditorStore ).removeBlock( clientId );
		} );
		await flushSubscribers();

		// Sanity: the apply-and-tag flow re-inserted and tagged the block.
		expect(
			blockMarkerOf( attributesOf( registry, clientId ) )?.type
		).toBe( 'pending-remove' );
		expect(
			registry.select( blockEditorStore ).isLastBlockChangePersistent()
		).toBe( false );
	} );

	it( 'marks the pending-insert marker write as non-persistent', async () => {
		const { registry } = setup();

		const inserted = createBlock( TEST_BLOCK_NAME, {
			content: 'Suggested insertion',
		} );
		await act( async () => {
			registry
				.dispatch( blockEditorStore )
				.insertBlock( inserted, 1, undefined, false );
		} );
		await flushSubscribers();

		expect(
			blockMarkerOf( attributesOf( registry, inserted.clientId ) )?.type
		).toBe( 'pending-insert' );
		expect(
			registry.select( blockEditorStore ).isLastBlockChangePersistent()
		).toBe( false );
	} );
	describe( 'on another author’s suggested block', () => {
		const anne = 3;
		const bob = 7;
		const twoBlocks = ( marker: any ) => [
			createBlock( TEST_BLOCK_NAME, {
				content: 'First',
				metadata: { suggestion: marker },
			} ),
			createBlock( TEST_BLOCK_NAME, { content: 'Second' } ),
		];

		it( 'nests a removal of the block instead of deleting it', async () => {
			const blocks = twoBlocks( {
				type: 'pending-insert',
				authorId: anne,
				commentId: 12,
			} );
			const { registry, getOverlay } = setup( {
				initialBlocks: blocks,
				currentUserId: bob,
			} );
			const { clientId } = blocks[ 0 ];
			await act( async () => {
				registry.dispatch( blockEditorStore ).removeBlock( clientId );
			} );
			await flushSubscribers();

			expect( markerOf( registry, clientId ) ).toEqual( {
				type: 'pending-insert',
				authorId: anne,
				commentId: 12,
				nested: [
					expect.objectContaining( {
						type: 'pending-remove',
						authorId: bob,
					} ),
				],
			} );
			expect( captureOf( getOverlay, clientId )?.type ).toBe(
				'block-remove'
			);
		} );

		it( 'still lets the author take back their own suggested block', async () => {
			const blocks = twoBlocks( {
				type: 'pending-insert',
				authorId: bob,
			} );
			const { registry } = setup( {
				initialBlocks: blocks,
				currentUserId: bob,
			} );
			await act( async () => {
				registry
					.dispatch( blockEditorStore )
					.removeBlock( blocks[ 0 ].clientId );
			} );
			await flushSubscribers();

			expect(
				registry.select( blockEditorStore ).getBlockOrder()
			).toEqual( [ blocks[ 1 ].clientId ] );
		} );

		it( 'adds a second removal to another author’s removal', async () => {
			const blocks = twoBlocks( {
				type: 'pending-remove',
				authorId: anne,
				commentId: 12,
			} );
			const { registry } = setup( {
				initialBlocks: blocks,
				currentUserId: bob,
			} );
			const { clientId } = blocks[ 0 ];
			await act( async () => {
				registry.dispatch( blockEditorStore ).removeBlock( clientId );
			} );
			await flushSubscribers();

			expect( markerOf( registry, clientId ) ).toMatchObject( {
				type: 'pending-remove',
				authorId: anne,
				commentId: 12,
				nested: [ { type: 'pending-remove', authorId: bob } ],
			} );
		} );

		it( 'nests a removal over another author’s move, leaving the move', async () => {
			const blocks = twoBlocks( {
				type: 'pending-move',
				authorId: anne,
				commentId: 12,
				fromAnchorClientId: null,
				fromParentClientId: null,
				fromIndex: 1,
			} );
			const { registry } = setup( {
				initialBlocks: blocks,
				currentUserId: bob,
			} );
			const { clientId } = blocks[ 0 ];
			await act( async () => {
				registry.dispatch( blockEditorStore ).removeBlock( clientId );
			} );
			await flushSubscribers();

			expect(
				registry.select( blockEditorStore ).getBlockOrder()
			).toEqual( [ clientId, blocks[ 1 ].clientId ] );
			expect( markerOf( registry, clientId ) ).toMatchObject( {
				type: 'pending-move',
				authorId: anne,
				commentId: 12,
				nested: [ { type: 'pending-remove', authorId: bob } ],
			} );
		} );

		it( 'keys an attribute change as the second author’s own proposal', async () => {
			const blocks = twoBlocks( {
				type: 'pending-attributes',
				authorId: anne,
				commentId: 12,
				after: { content: 'Anne' },
			} );
			const { registry } = setup( {
				initialBlocks: blocks,
				currentUserId: bob,
			} );
			const { clientId } = blocks[ 0 ];
			await act( async () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( clientId, { content: 'Bob' } );
			} );
			await flushSubscribers();

			expect( attributesOf( registry, clientId ).content ).toBe(
				'First'
			);
			expect( markerOf( registry, clientId ) ).toMatchObject( {
				type: 'pending-attributes',
				authorId: anne,
				after: { content: 'Anne' },
				nested: [
					{
						type: 'pending-attributes',
						authorId: bob,
						after: { content: 'Bob' },
					},
				],
			} );
		} );

		it( 'moves a block another author suggested changing, nesting their change', async () => {
			const blocks = twoBlocks( {
				type: 'pending-attributes',
				authorId: anne,
				commentId: 12,
				after: { content: 'Anne' },
			} );
			const { registry } = setup( {
				initialBlocks: blocks,
				currentUserId: bob,
			} );
			const { clientId } = blocks[ 0 ];
			await act( async () => {
				registry
					.dispatch( blockEditorStore )
					.moveBlockToPosition( clientId, '', '', 1 );
			} );
			await flushSubscribers();

			expect(
				registry.select( blockEditorStore ).getBlockOrder()
			).toEqual( [ blocks[ 1 ].clientId, clientId ] );
			expect( markerOf( registry, clientId ) ).toMatchObject( {
				type: 'pending-move',
				authorId: bob,
				fromIndex: 0,
				nested: [
					{
						type: 'pending-attributes',
						authorId: anne,
						commentId: 12,
						after: { content: 'Anne' },
					},
				],
			} );
		} );

		it( 'puts back a move of a block another author suggested moving', async () => {
			const blocks = twoBlocks( {
				type: 'pending-move',
				authorId: anne,
				commentId: 12,
				fromAnchorClientId: null,
				fromParentClientId: null,
				fromIndex: 1,
			} );
			const { registry } = setup( {
				initialBlocks: blocks,
				currentUserId: bob,
			} );
			const { clientId } = blocks[ 0 ];
			await act( async () => {
				registry
					.dispatch( blockEditorStore )
					.moveBlockToPosition( clientId, '', '', 1 );
			} );
			await flushSubscribers();

			expect(
				registry.select( blockEditorStore ).getBlockOrder()
			).toEqual( [ clientId, blocks[ 1 ].clientId ] );
			expect( markerOf( registry, clientId ) ).toMatchObject( {
				type: 'pending-move',
				authorId: anne,
				commentId: 12,
			} );
			expect(
				registry
					.select( noticesStore )
					.getNotices()
					.map( ( notice: any ) => notice.id )
			).toContain( 'suggestion-move-over-move' );
		} );

		it( 'turns an edit inside another author’s suggested block into a proposal', async () => {
			const blocks = twoBlocks( {
				type: 'pending-insert',
				authorId: anne,
				commentId: 12,
			} );
			const { registry } = setup( {
				initialBlocks: blocks,
				currentUserId: bob,
			} );
			const { clientId } = blocks[ 0 ];
			await act( async () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( clientId, { content: 'Bob' } );
			} );
			await flushSubscribers();

			expect( attributesOf( registry, clientId ).content ).toBe(
				'First'
			);
			expect(
				markerOf( registry, clientId )?.nested?.[ 0 ]
			).toMatchObject( {
				type: 'pending-attributes',
				authorId: bob,
				after: { content: 'Bob' },
			} );
		} );

		it( 'turns an edit inside a suggested block with no author into a proposal', async () => {
			const blocks = twoBlocks( { type: 'pending-insert' } );
			const { registry } = setup( {
				initialBlocks: blocks,
				currentUserId: bob,
			} );
			const { clientId } = blocks[ 0 ];
			await act( async () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( clientId, { content: 'Bob' } );
			} );
			await flushSubscribers();

			expect( attributesOf( registry, clientId ).content ).toBe(
				'First'
			);
			expect(
				markerOf( registry, clientId )?.nested?.[ 0 ]
			).toMatchObject( {
				type: 'pending-attributes',
				authorId: bob,
				after: { content: 'Bob' },
			} );
		} );
	} );
} );

describe( 'isAcceptedSuggestionChange', () => {
	const proposal = ( after: any, authorId = 1 ) => ( {
		type: 'pending-attributes',
		authorId,
		after,
	} );

	function isAccepted( before: any, current: any ) {
		const baseline = adoptSystemMetadata( before, current );
		return isAcceptedSuggestionChange(
			before,
			baseline,
			current,
			diffAttributes( baseline, current )!
		);
	}

	it( 'returns false when the block proposed nothing', () => {
		expect( isAccepted( { content: 'A' }, { content: 'B' } ) ).toBe(
			false
		);
	} );

	it( 'returns true when the proposed values land and the proposal is dropped', () => {
		expect(
			isAccepted(
				{
					content: 'A',
					level: 2,
					metadata: {
						noteId: 42,
						suggestion: proposal( { content: 'B', level: 3 } ),
					},
				},
				{ content: 'B', level: 3, metadata: { noteId: 42 } }
			)
		).toBe( true );
	} );

	it( 'returns false when the proposal is still on the block', () => {
		const metadata = { suggestion: proposal( { level: 3 } ) };
		expect(
			isAccepted( { level: 2, metadata }, { level: 3, metadata } )
		).toBe( false );
	} );

	it( 'returns false when a changed value was not proposed', () => {
		expect(
			isAccepted(
				{
					content: 'A',
					level: 2,
					metadata: { suggestion: proposal( { level: 3 } ) },
				},
				{ content: 'B', level: 3 }
			)
		).toBe( false );
	} );

	it( 'recognizes one of two nested proposals', () => {
		const mine = proposal( { content: 'B' }, 1 );
		const theirs = proposal( { level: 3 }, 2 );
		expect(
			isAccepted(
				{
					content: 'A',
					level: 2,
					metadata: { suggestion: { ...mine, nested: [ theirs ] } },
				},
				{ content: 'A', level: 3, metadata: { suggestion: mine } }
			)
		).toBe( true );
	} );

	it( 'recognizes a proposed block name, which keeps the other metadata', () => {
		expect(
			isAccepted(
				{
					metadata: {
						name: 'Old',
						noteId: 42,
						suggestion: proposal( { metadata: { name: 'New' } } ),
					},
				},
				{ metadata: { name: 'New', noteId: 42 } }
			)
		).toBe( true );
	} );

	it( 'matches a proposed string against the rich text it becomes', () => {
		expect(
			isAccepted(
				{
					content: RichTextData.fromHTMLString( 'A' ),
					metadata: {
						noteId: 42,
						suggestion: proposal( { content: 'B' } ),
					},
				},
				{
					content: RichTextData.fromHTMLString( 'B' ),
					metadata: { noteId: 42 },
				}
			)
		).toBe( true );
	} );
} );

describe( 'isAppliedRemoval', () => {
	const removed = { metadata: { noteId: [ 7 ] } };
	const coreSelect = ( status: string ) => ( {
		getSuggestion: () =>
			getSuggestionNote( {
				meta: {
					_wp_suggestion_status: status,
					_wp_suggestion: JSON.stringify( {
						schemaVersion: 2,
						operations: [ { type: 'block-remove' } ],
					} ),
				},
			} ),
	} );

	it.each( [ 'applied', 'applied-unsaved' ] )(
		'recognizes a removal accepted as %s, so a peer keeps it removed',
		( status ) => {
			expect( isAppliedRemoval( coreSelect( status ), removed ) ).toBe(
				true
			);
		}
	);

	it.each( [ 'pending', 'rejected-unsaved', 'rejected', 'outdated' ] )(
		'does not treat %s as an accepted removal',
		( status ) => {
			expect( isAppliedRemoval( coreSelect( status ), removed ) ).toBe(
				false
			);
		}
	);
} );

describe( 'stripSystemMetadata', () => {
	it( 'returns the payload unchanged when there is no metadata', () => {
		const payload = { content: 'Hi' };
		expect( stripSystemMetadata( payload ) ).toBe( payload );
	} );

	it( 'returns the payload unchanged when metadata has no system keys', () => {
		const payload = { metadata: { name: 'Section' } };
		expect( stripSystemMetadata( payload ) ).toBe( payload );
	} );

	it( 'drops noteId from metadata while keeping other keys', () => {
		const payload = { metadata: { noteId: 5, name: 'Section' } };
		expect( stripSystemMetadata( payload ) ).toEqual( {
			metadata: { name: 'Section' },
		} );
	} );

	it( 'drops the metadata key entirely when only system keys remain', () => {
		const payload = { content: 'Hi', metadata: { noteId: 5 } };
		expect( stripSystemMetadata( payload ) ).toEqual( {
			content: 'Hi',
		} );
	} );

	it( 'preserves other top-level keys', () => {
		const payload = {
			content: 'Hi',
			level: 3,
			metadata: { noteId: 5, name: 'Heading' },
		};
		expect( stripSystemMetadata( payload ) ).toEqual( {
			content: 'Hi',
			level: 3,
			metadata: { name: 'Heading' },
		} );
	} );
} );

describe( 'topLevelRemoved', () => {
	it( 'returns the input when every removed block has a live parent', () => {
		const parentByClientId = new Map( [
			[ 'a', null ],
			[ 'b', null ],
		] );
		expect( topLevelRemoved( [ 'a', 'b' ], parentByClientId ) ).toEqual( [
			'a',
			'b',
		] );
	} );

	it( 'filters out descendants of other removed blocks', () => {
		const parentByClientId = new Map( [
			[ 'parent', null ],
			[ 'child', 'parent' ],
			[ 'grandchild', 'child' ],
		] );
		expect(
			topLevelRemoved(
				[ 'parent', 'child', 'grandchild' ],
				parentByClientId
			)
		).toEqual( [ 'parent' ] );
	} );

	it( 'keeps siblings whose parent is still live', () => {
		const parentByClientId = new Map( [
			[ 'liveParent', null ],
			[ 'sibling-a', 'liveParent' ],
			[ 'sibling-b', 'liveParent' ],
		] );
		expect(
			topLevelRemoved( [ 'sibling-a', 'sibling-b' ], parentByClientId )
		).toEqual( [ 'sibling-a', 'sibling-b' ] );
	} );
} );

describe( 'withSuggestionMarker', () => {
	it( 'attaches the marker to a fresh metadata object', () => {
		expect(
			withSuggestionMarker( undefined, { type: 'pending-remove' } )
		).toEqual( { suggestion: { type: 'pending-remove' } } );
	} );

	it( 'preserves existing metadata fields when adding the marker', () => {
		expect(
			withSuggestionMarker(
				{ noteId: 7, name: 'Hero' },
				{ type: 'pending-remove' }
			)
		).toEqual( {
			noteId: 7,
			name: 'Hero',
			suggestion: { type: 'pending-remove' },
		} );
	} );

	it( 'replaces an existing marker rather than merging', () => {
		expect(
			withSuggestionMarker(
				{ suggestion: { type: 'pending-insert', commentId: 1 } },
				{ type: 'pending-remove' }
			).suggestion
		).toEqual( { type: 'pending-remove' } );
	} );
} );

describe( 'lcsClientIds', () => {
	it( 'returns the full sequence when both sides match', () => {
		const lcs = lcsClientIds( [ 'a', 'b', 'c' ], [ 'a', 'b', 'c' ] );
		expect( Array.from( lcs ).sort() ).toEqual( [ 'a', 'b', 'c' ] );
	} );

	it( 'identifies the moved-block as the one absent from the LCS', () => {
		// [A, B, C, D] → [A, C, D, B]: B is the moved block; A, C, D form
		// the longest stable subsequence.
		const lcs = lcsClientIds(
			[ 'a', 'b', 'c', 'd' ],
			[ 'a', 'c', 'd', 'b' ]
		);
		expect( Array.from( lcs ).sort() ).toEqual( [ 'a', 'c', 'd' ] );
		expect( lcs.has( 'b' ) ).toBe( false );
	} );

	it( 'returns an empty set when either side is empty', () => {
		expect( lcsClientIds( [], [ 'a' ] ).size ).toBe( 0 );
		expect( lcsClientIds( [ 'a' ], [] ).size ).toBe( 0 );
	} );
} );

describe( 'stableSiblingSet', () => {
	it( 'attributes an ambiguous adjacent swap to the selected block', () => {
		// [A, B, C] → [B, A, C] could be "B moved up" or "A moved down";
		// pure LCS can pick either. The selection breaks the tie: B was
		// the block the user acted on, so A and C are stable.
		const stable = stableSiblingSet(
			[ 'a', 'b', 'c' ],
			[ 'b', 'a', 'c' ],
			new Set( [ 'b' ] )
		);
		expect( Array.from( stable ).sort() ).toEqual( [ 'a', 'c' ] );
	} );

	it( 'flags every block of a multi-selection that moved together', () => {
		const stable = stableSiblingSet(
			[ 'a', 'b', 'c', 'd' ],
			[ 'b', 'c', 'a', 'd' ],
			new Set( [ 'b', 'c' ] )
		);
		expect( Array.from( stable ).sort() ).toEqual( [ 'a', 'd' ] );
	} );

	it( 'keeps a selected block stable when it did not change position', () => {
		// C is selected alongside B, but only B moved: C keeps its slot in
		// the candidate order and must not be tagged.
		const stable = stableSiblingSet(
			[ 'a', 'b', 'c', 'd' ],
			[ 'b', 'a', 'c', 'd' ],
			new Set( [ 'b', 'c' ] )
		);
		expect( Array.from( stable ).sort() ).toEqual( [ 'a', 'c', 'd' ] );
	} );

	it( 'falls back to the LCS when the selection does not explain the reorder', () => {
		// B is selected but C is what moved — removing B from both orders
		// does not leave equal sequences, so the LCS heuristic decides.
		const stable = stableSiblingSet(
			[ 'a', 'b', 'c', 'd' ],
			[ 'c', 'a', 'b', 'd' ],
			new Set( [ 'b' ] )
		);
		expect( Array.from( stable ).sort() ).toEqual( [ 'a', 'b', 'd' ] );
	} );

	it( 'falls back to the LCS when nothing is selected', () => {
		const stable = stableSiblingSet(
			[ 'a', 'b', 'c', 'd' ],
			[ 'a', 'c', 'd', 'b' ],
			new Set()
		);
		expect( Array.from( stable ).sort() ).toEqual( [ 'a', 'c', 'd' ] );
	} );
} );

describe( 'isPartOfPendingInsertion', () => {
	const buildSelectors = ( {
		markers = {},
		parents = {},
	}: {
		markers?: Record< string, string >;
		parents?: Record< string, string[] >;
	} = {} ) => ( {
		getBlockAttributes: ( id: string ) =>
			markers[ id ]
				? { metadata: { suggestion: { type: markers[ id ] } } }
				: {},
		getBlockParents: ( id: string ) => parents[ id ] ?? [],
	} );

	it( 'returns true when the block itself is pending-insert', () => {
		const selectors = buildSelectors( {
			markers: { a: 'pending-insert' },
		} );
		expect( isPartOfPendingInsertion( selectors, 'a' ) ).toBe( true );
	} );

	it( 'returns true when an ancestor is pending-insert', () => {
		const selectors = buildSelectors( {
			markers: { group: 'pending-insert' },
			parents: { child: [ 'group' ] },
		} );
		expect( isPartOfPendingInsertion( selectors, 'child' ) ).toBe( true );
	} );

	it( 'returns false for other marker types and unmarked blocks', () => {
		const selectors = buildSelectors( {
			markers: { a: 'pending-remove', b: 'pending-move' },
			parents: { c: [ 'a' ] },
		} );
		expect( isPartOfPendingInsertion( selectors, 'b' ) ).toBe( false );
		expect( isPartOfPendingInsertion( selectors, 'c' ) ).toBe( false );
		expect( isPartOfPendingInsertion( selectors, 'unknown' ) ).toBe(
			false
		);
	} );

	it( 'returns false when selectors are unavailable', () => {
		expect( isPartOfPendingInsertion( undefined, 'a' ) ).toBe( false );
	} );
} );

describe( 'pairReplacedBlocks', () => {
	it( 'returns no groups when the fire held only insertions', () => {
		expect(
			pairReplacedBlocks(
				[ { clientId: 'new', parentClientId: null } ],
				[],
				new Map()
			).size
		).toBe( 0 );
	} );

	it( 'returns no groups when the fire held only removals', () => {
		expect(
			pairReplacedBlocks(
				[],
				[ 'gone' ],
				new Map( [ [ 'gone', null ] ] )
			).size
		).toBe( 0 );
	} );

	it( 'gives both halves of a same-parent replacement one shared id', () => {
		const groups = pairReplacedBlocks(
			[ { clientId: 'quote', parentClientId: null } ],
			[ 'paragraph' ],
			new Map( [ [ 'paragraph', null ] ] )
		);
		expect( groups.get( 'quote' ) ).toEqual( expect.any( String ) );
		expect( groups.get( 'paragraph' ) ).toBe( groups.get( 'quote' ) );
	} );

	it( 'groups a many-to-one transform under a single id', () => {
		const groups = pairReplacedBlocks(
			[ { clientId: 'quote', parentClientId: null } ],
			[ 'p1', 'p2', 'p3' ],
			new Map( [
				[ 'p1', null ],
				[ 'p2', null ],
				[ 'p3', null ],
			] )
		);
		const groupId = groups.get( 'quote' );
		expect( groups.get( 'p1' ) ).toBe( groupId );
		expect( groups.get( 'p2' ) ).toBe( groupId );
		expect( groups.get( 'p3' ) ).toBe( groupId );
	} );

	it( 'does not pair an insertion with a removal in a different parent', () => {
		const groups = pairReplacedBlocks(
			[ { clientId: 'inGroup', parentClientId: 'group' } ],
			[ 'atRoot' ],
			new Map( [ [ 'atRoot', null ] ] )
		);
		expect( groups.size ).toBe( 0 );
	} );

	it( 'mints a distinct id per parent', () => {
		const groups = pairReplacedBlocks(
			[
				{ clientId: 'newRoot', parentClientId: null },
				{ clientId: 'newInner', parentClientId: 'group' },
			],
			[ 'oldRoot', 'oldInner' ],
			new Map( [
				[ 'oldRoot', null ],
				[ 'oldInner', 'group' ],
			] )
		);
		expect( groups.get( 'newRoot' ) ).toBe( groups.get( 'oldRoot' ) );
		expect( groups.get( 'newInner' ) ).toBe( groups.get( 'oldInner' ) );
		expect( groups.get( 'newRoot' ) ).not.toBe( groups.get( 'newInner' ) );
	} );
} );
