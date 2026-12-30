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
	registerBlockType,
	unregisterBlockType,
	getBlockTypes,
} from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import {
	unregisterSuggestionFormats,
	registerSuggestionFormat,
} from '../../inline-suggestions';
import {
	operationsFromMarker,
	applyOperations,
	hasAttributeConflict,
	parseSuggestionPayload,
	payloadByteLength,
	PAYLOAD_MAX_BYTES,
	findStructuralOp,
	findInlineOp,
	clearSuggestionMarkerAttributes,
	isAttributeEqual,
} from '../operations';
import { useSuggestionsProvider } from '../provider';
import { getSuggestionsResolvedThisSession } from '../decision-state';
import { SuggestionSessionProvider } from '../suggestion-session';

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

describe( 'operationsFromMarker', () => {
	it( 'emits one attribute-set op per changed key', () => {
		const ops = operationsFromMarker(
			{ content: 'Hello', level: 2 },
			{ content: 'Hi', level: 3 }
		);
		expect( ops ).toEqual( [
			{
				type: 'attribute-set',
				attribute: 'content',
				before: 'Hello',
				after: 'Hi',
			},
			{
				type: 'attribute-set',
				attribute: 'level',
				before: 2,
				after: 3,
			},
		] );
	} );

	it( 'skips attributes that equal their baseline', () => {
		const ops = operationsFromMarker(
			{ content: 'Same', level: 2 },
			{ content: 'Same', level: 3 }
		);
		expect( ops ).toEqual( [
			{
				type: 'attribute-set',
				attribute: 'level',
				before: 2,
				after: 3,
			},
		] );
	} );

	it( 'deep-compares object-valued attributes', () => {
		const ops = operationsFromMarker(
			{ style: { typography: { fontSize: '16px' } } },
			{ style: { typography: { fontSize: '16px' } } }
		);
		expect( ops ).toEqual( [] );
	} );

	it( 'is insensitive to key order in object-valued attributes', () => {
		// `style` re-emitted with reordered keys must not appear as a
		// changed attribute. A naive JSON.stringify compare would flag it.
		const ops = operationsFromMarker(
			{ style: { typography: { fontSize: '16px' }, color: 'red' } },
			{ style: { color: 'red', typography: { fontSize: '16px' } } }
		);
		expect( ops ).toEqual( [] );
	} );

	it( 'compares arrays element-wise', () => {
		expect(
			operationsFromMarker(
				{ classes: [ 'a', 'b' ] },
				{ classes: [ 'a', 'b' ] }
			)
		).toEqual( [] );
		const ops = operationsFromMarker(
			{ classes: [ 'a', 'b' ] },
			{ classes: [ 'b', 'a' ] }
		);
		expect( ops ).toHaveLength( 1 );
		expect( ops[ 0 ].attribute ).toBe( 'classes' );
	} );

	it( 'captures a null baseline when the attribute is new', () => {
		const ops = operationsFromMarker( {}, { url: 'https://x.test' } );
		expect( ops ).toEqual( [
			{
				type: 'attribute-set',
				attribute: 'url',
				before: null,
				after: 'https://x.test',
			},
		] );
	} );

	it( 'records a metadata proposal by the keys it changes', () => {
		const suggestion = { type: 'pending-attributes' };
		const live = {
			metadata: { noteId: [ 1 ], suggestion, name: 'Hero', bindings: {} },
		};
		// The baseline names neither the marker nor the note link.
		expect(
			operationsFromMarker( live, { metadata: { name: 'Banner' } } )
		).toEqual( [
			{
				type: 'attribute-set',
				attribute: 'metadata',
				before: { name: 'Hero' },
				after: { name: 'Banner' },
			},
		] );
		expect(
			operationsFromMarker( live, { metadata: { name: null } } )
		).toEqual( [
			{
				type: 'attribute-set',
				attribute: 'metadata',
				before: { name: 'Hero' },
				after: { name: null },
			},
		] );
		expect(
			operationsFromMarker( live, { metadata: { name: 'Hero' } } )
		).toEqual( [] );
	} );

	it( 'returns an empty array for an empty proposal', () => {
		expect( operationsFromMarker( { a: 1 }, {} ) ).toEqual( [] );
		expect( operationsFromMarker( { a: 1 }, null ) ).toEqual( [] );
	} );
} );

describe( 'applyOperations', () => {
	it( 'applies attribute-set operations to produce new attributes', () => {
		const result = applyOperations(
			{ content: 'Hello', level: 2, align: 'left' },
			[
				{
					type: 'attribute-set',
					attribute: 'content',
					before: 'Hello',
					after: 'Hi',
				},
				{
					type: 'attribute-set',
					attribute: 'level',
					before: 2,
					after: 3,
				},
			]
		);
		expect( result ).toEqual( {
			content: 'Hi',
			level: 3,
			align: 'left',
		} );
	} );

	it( 'removes a metadata key proposed as null and keeps the others', () => {
		const suggestion = { type: 'pending-attributes' };
		const result = applyOperations(
			{
				metadata: {
					noteId: [ 1 ],
					suggestion,
					name: 'Hero',
					bindings: { a: 1 },
				},
			},
			[
				{
					type: 'attribute-set',
					attribute: 'metadata',
					before: { name: 'Hero' },
					after: { name: null },
				},
			]
		);
		expect( result.metadata ).toEqual( {
			noteId: [ 1 ],
			suggestion,
			bindings: { a: 1 },
		} );
	} );

	it( 'returns a copy even when operations are empty', () => {
		const attrs = { content: 'Same' };
		const result = applyOperations( attrs, [] );
		expect( result ).toEqual( attrs );
		expect( result ).not.toBe( attrs );
	} );

	it( 'composes with clearSuggestionMarkerAttributes to produce the inserted-block apply payload', () => {
		// When applying a block-insert-after suggestion the live block on
		// the accepter's side is in its captured-at-insertion shape — the
		// suggester's interceptor diverted any subsequent typing into the
		// overlay rather than committing it. Apply must (1) materialize
		// those overlay edits as attribute-set ops, AND (2) clear the
		// pending-insert marker. Combining `applyOperations` with
		// `clearSuggestionMarkerAttributes` yields the merged payload the
		// provider hands to `updateBlockAttributes`.
		const liveAttributes = {
			content: '',
			metadata: {
				noteId: [ 42 ],
				suggestion: { type: 'pending-insert' },
			},
		};
		const operations = [
			{
				type: 'block-insert-after',
				clientId: 'abc',
				blockName: 'core/paragraph',
				anchorClientId: null,
				parentClientId: null,
				block: { name: 'core/paragraph', attributes: { content: '' } },
			},
			{
				type: 'attribute-set',
				attribute: 'content',
				before: '',
				after: 'Hello world',
			},
		];

		const withOpsApplied = applyOperations( liveAttributes, operations );
		const markerCleared = clearSuggestionMarkerAttributes( withOpsApplied );
		const finalAttributes = markerCleared
			? { ...withOpsApplied, ...markerCleared }
			: withOpsApplied;

		// The typed content is committed to the live block...
		expect( finalAttributes.content ).toBe( 'Hello world' );
		// ...and the pending-insert marker is gone, while noteId
		// (system metadata) is preserved.
		expect( finalAttributes.metadata ).toEqual( { noteId: [ 42 ] } );
		expect( finalAttributes.metadata.suggestion ).toBeUndefined();
	} );
} );

describe( 'isAttributeEqual', () => {
	it( 'reads a number the way JSON from PHP gives it back as the same number', () => {
		// PHP encodes a float with a fraction and a large integer in
		// exponent form; JavaScript parses both to the number typed.
		expect( isAttributeEqual( 3, JSON.parse( '3.0' ) ) ).toBe( true );
		expect(
			isAttributeEqual(
				{ size: 12345678901234567890 },
				JSON.parse( '{"size":1.2345678901234567e+19}' )
			)
		).toBe( true );
		expect( isAttributeEqual( 3, JSON.parse( '3.5' ) ) ).toBe( false );
	} );
} );

describe( 'payloadByteLength', () => {
	it( 'measures ASCII payload byte length', () => {
		// {"a":"hello"} is 13 bytes.
		expect( payloadByteLength( { a: 'hello' } as any ) ).toBe( 13 );
	} );

	it( 'counts multi-byte characters by UTF-8 byte length', () => {
		// {"a":"€"} = 8 ASCII bytes + 3 bytes for the euro sign = 11.
		expect( payloadByteLength( { a: '€' } as any ) ).toBe( 11 );
	} );

	it( 'exposes a numeric size cap', () => {
		expect( PAYLOAD_MAX_BYTES ).toBeGreaterThan( 0 );
		expect( typeof PAYLOAD_MAX_BYTES ).toBe( 'number' );
	} );
} );

describe( 'hasAttributeConflict', () => {
	const CONTENT_OP = {
		type: 'attribute-set',
		attribute: 'content',
		before: 'Hello',
		after: 'Hi',
	};

	it( 'returns false when the targeted attribute still matches the baseline', () => {
		expect(
			hasAttributeConflict( { content: 'Hello', level: 2 }, [
				CONTENT_OP,
			] )
		).toBe( false );
	} );

	it( 'returns true when the targeted attribute has diverged', () => {
		expect(
			hasAttributeConflict( { content: 'Hola' }, [ CONTENT_OP ] )
		).toBe( true );
	} );

	it( 'compares a metadata proposal by the keys it changes', () => {
		const rename = {
			type: 'attribute-set',
			attribute: 'metadata',
			before: null,
			after: { name: 'Hero' },
		};
		// The marker and the note link are not part of the proposal.
		expect(
			hasAttributeConflict(
				{ metadata: { noteId: [ 1 ], suggestion: {} } },
				[ rename ]
			)
		).toBe( false );
		expect(
			hasAttributeConflict( { metadata: { name: 'Renamed since' } }, [
				rename,
			] )
		).toBe( true );
	} );

	it( 'reads no conflict into a rename or a reset of a named block', () => {
		const live = { metadata: { noteId: [ 1 ], name: 'Hero' } };
		for ( const after of [ { name: 'Banner' }, { name: null } ] ) {
			const op = {
				type: 'attribute-set',
				attribute: 'metadata',
				before: { name: 'Hero' },
				after,
			};
			expect( hasAttributeConflict( live, [ op ] ) ).toBe( false );
			expect(
				hasAttributeConflict( { metadata: { name: 'Other' } }, [ op ] )
			).toBe( true );
		}
	} );

	it( 'reads a key the block holds as undefined as a key the baseline left out', () => {
		const op = {
			type: 'attribute-set',
			attribute: 'style',
			before: { color: { background: 'blue' } },
			after: null,
		};
		expect(
			hasAttributeConflict(
				{ style: { color: { text: undefined, background: 'blue' } } },
				[ op ]
			)
		).toBe( false );
		expect(
			hasAttributeConflict(
				{ style: { color: { text: 'red', background: 'blue' } } },
				[ op ]
			)
		).toBe( true );
	} );

	it( 'ignores unrelated attribute changes on the block', () => {
		// Post modified bumps often because an unrelated attribute (or another
		// block entirely) changed — those should never count as a conflict
		// for this suggestion.
		expect(
			hasAttributeConflict(
				{ content: 'Hello', level: 3, align: 'center' },
				[ CONTENT_OP ]
			)
		).toBe( false );
	} );

	it( 'deep-compares object-valued attributes', () => {
		const op = {
			type: 'attribute-set',
			attribute: 'style',
			before: { typography: { fontSize: '16px' } },
			after: { typography: { fontSize: '20px' } },
		};
		expect(
			hasAttributeConflict(
				{ style: { typography: { fontSize: '16px' } } },
				[ op ]
			)
		).toBe( false );
		expect(
			hasAttributeConflict(
				{ style: { typography: { fontSize: '18px' } } },
				[ op ]
			)
		).toBe( true );
	} );

	it( 'treats a null baseline as equal to a missing current attribute', () => {
		const op = {
			type: 'attribute-set',
			attribute: 'url',
			before: null,
			after: 'https://x.test',
		};
		expect( hasAttributeConflict( {}, [ op ] ) ).toBe( false );
		expect(
			hasAttributeConflict( { url: 'https://other.test' }, [ op ] )
		).toBe( true );
	} );

	it( 'returns false for malformed input', () => {
		expect( hasAttributeConflict( {}, undefined ) ).toBe( false );
		expect( hasAttributeConflict( {}, [] ) ).toBe( false );
	} );

	it( 'compares string baselines against wrapper-object live values via toString', () => {
		// Regression: rich-text attributes are stored on a block as
		// `RichTextData` instances but serialize into the suggestion payload
		// as plain strings. Without a string-vs-wrapper fallback,
		// `hasAttributeConflict` flagged every content suggestion as stale
		// because `typeof string` !== `typeof object`, which short-circuited
		// the apply flow into a never-visible "Accept anyway" dialog.
		const wrapper = {
			toString() {
				return 'Hello';
			},
		};
		const wrapperOther = {
			toString() {
				return 'Hola';
			},
		};
		expect(
			hasAttributeConflict( { content: wrapper }, [ CONTENT_OP ] )
		).toBe( false );
		expect(
			hasAttributeConflict( { content: wrapperOther }, [ CONTENT_OP ] )
		).toBe( true );
	} );

	it( 'returns false for a block-insert-after payload even when attribute-set ops appear divergent', () => {
		// The overlay baseline for an inserted block is `{}` — every
		// attribute-set op the auto-save loop persists carries
		// `before: null` regardless of what the user typed. Comparing
		// that against the live (already-typed-into) block on the
		// accepting client must not fire the staleness prompt.
		const operations = [
			{
				type: 'block-insert-after',
				clientId: 'inserted',
				blockName: 'core/paragraph',
				anchorClientId: 'anchor',
				parentClientId: null,
				block: {
					name: 'core/paragraph',
					attributes: { content: 'Hi' },
					innerBlocks: [],
				},
			},
			{
				type: 'attribute-set',
				attribute: 'content',
				before: null,
				after: 'Hi',
			},
		];
		expect( hasAttributeConflict( { content: 'Hi' }, operations ) ).toBe(
			false
		);
	} );
} );

describe( 'parseSuggestionPayload', () => {
	it( 'parses a valid current-version JSON payload', () => {
		const raw = JSON.stringify( {
			schemaVersion: 2,
			blockName: 'core/paragraph',
			baseRevision: '2026-04-15T00:00:00',
			operations: [
				{
					type: 'attribute-set',
					attribute: 'content',
					before: 'a',
					after: 'b',
				},
			],
		} );
		const result = parseSuggestionPayload( raw )!;
		expect( result ).not.toBeNull();
		expect( result.schemaVersion ).toBe( 2 );
		expect( result.operations ).toHaveLength( 1 );
		expect( result.blockName ).toBe( 'core/paragraph' );
	} );

	it( 'migrates a v1 payload forward to the current version', () => {
		const raw = JSON.stringify( {
			schemaVersion: 1,
			blockName: 'core/paragraph',
			baseRevision: null,
			operations: [
				{
					type: 'attribute-set',
					attribute: 'content',
					before: 'a',
					after: 'b',
				},
			],
		} );
		const result = parseSuggestionPayload( raw )!;
		expect( result ).not.toBeNull();
		expect( result.schemaVersion ).toBe( 2 );
		expect( result.operations ).toHaveLength( 1 );
	} );

	it( 'treats a missing schemaVersion as v1 and migrates it', () => {
		const raw = JSON.stringify( {
			blockName: 'core/paragraph',
			baseRevision: null,
			operations: [
				{
					type: 'attribute-set',
					attribute: 'content',
					before: 'a',
					after: 'b',
				},
			],
		} );
		const result = parseSuggestionPayload( raw )!;
		expect( result ).not.toBeNull();
		expect( result.schemaVersion ).toBe( 2 );
	} );

	it( 'refuses a payload whose version is not a whole number', () => {
		// A version this editor cannot read is not an older one.
		for ( const schemaVersion of [ '3', '2', 2.5, 0, null, [ 3 ] ] ) {
			expect(
				parseSuggestionPayload(
					JSON.stringify( {
						schemaVersion,
						blockName: 'core/paragraph',
						operations: [],
					} )
				)
			).toBeNull();
		}
	} );

	it( 'refuses a payload from a newer editor', () => {
		const raw = JSON.stringify( {
			schemaVersion: 99,
			blockName: 'core/paragraph',
			baseRevision: null,
			operations: [
				{
					type: 'block-rotate',
					clientId: 'x',
				},
			],
		} );
		expect( parseSuggestionPayload( raw ) ).toBeNull();
	} );

	it( 'returns null for missing, empty, or invalid input', () => {
		expect( parseSuggestionPayload( undefined ) ).toBeNull();
		expect( parseSuggestionPayload( '' ) ).toBeNull();
		expect( parseSuggestionPayload( 'not json' ) ).toBeNull();
		expect( parseSuggestionPayload( '42' ) ).toBeNull();
		expect(
			parseSuggestionPayload( JSON.stringify( { noOps: true } ) )
		).toBeNull();
	} );
} );

describe( 'findStructuralOp', () => {
	it( 'returns null for a payload of attribute-set ops only', () => {
		expect(
			findStructuralOp( [
				{ type: 'attribute-set', attribute: 'content', after: 'x' },
			] )
		).toBeNull();
	} );

	it( 'returns the block-remove op when present', () => {
		const op = {
			type: 'block-remove',
			clientId: 'abc',
			blockName: 'core/paragraph',
		};
		expect(
			findStructuralOp( [
				{ type: 'attribute-set', attribute: 'x', after: 1 },
				op,
			] )
		).toBe( op );
	} );

	it( 'recognizes block-insert-after and block-move op types', () => {
		expect(
			findStructuralOp( [ { type: 'block-insert-after' } ] )?.type
		).toBe( 'block-insert-after' );
		expect( findStructuralOp( [ { type: 'block-move' } ] )?.type ).toBe(
			'block-move'
		);
	} );

	it( 'returns null for non-array input', () => {
		expect( findStructuralOp( null ) ).toBeNull();
		expect( findStructuralOp( undefined ) ).toBeNull();
	} );
} );

describe( 'findInlineOp', () => {
	it( 'returns the inline-suggestion op when present', () => {
		const op = findInlineOp( [
			{ type: 'attribute-set', attribute: 'level', before: 2, after: 3 },
			{
				type: 'inline-suggestion',
				attribute: 'content',
				suggestionType: 'del',
			},
		] );
		expect( op?.type ).toBe( 'inline-suggestion' );
		expect( op?.attribute ).toBe( 'content' );
	} );

	it( 'returns null when there is no inline op', () => {
		expect(
			findInlineOp( [ { type: 'attribute-set', attribute: 'content' } ] )
		).toBeNull();
		expect( findInlineOp( [ { type: 'block-remove' } ] ) ).toBeNull();
	} );

	it( 'returns null for non-array input', () => {
		expect( findInlineOp( null ) ).toBeNull();
		expect( findInlineOp( undefined ) ).toBeNull();
	} );
} );

describe( 'clearSuggestionMarkerAttributes', () => {
	it( 'returns null when there is no marker to clear', () => {
		expect( clearSuggestionMarkerAttributes( {} ) ).toBeNull();
		expect(
			clearSuggestionMarkerAttributes( { metadata: { noteId: 1 } } )
		).toBeNull();
	} );

	it( 'strips the suggestion field while preserving other metadata', () => {
		expect(
			clearSuggestionMarkerAttributes( {
				content: 'hi',
				metadata: { noteId: 7, suggestion: { type: 'pending-remove' } },
			} )
		).toEqual( { metadata: { noteId: 7 } } );
	} );

	it( 'drops a proposal riding on a structural marker: the one note carried both ops', () => {
		expect(
			clearSuggestionMarkerAttributes( {
				metadata: {
					noteId: [ 7 ],
					suggestion: {
						type: 'pending-move',
						fromIndex: 1,
						authorId: 4,
						commentId: 7,
						after: { level: 3 },
					},
				},
			} )
		).toEqual( { metadata: { noteId: [ 7 ] } } );
	} );
} );

/*
 * Minimal `core/interface` stub tracking only the active complementary
 * area — the piece of state `createSuggestion` reads and writes when
 * surfacing a new note. Registered under the production store name so
 * the provider's descriptor-based lookups resolve to it.
 */
function createStubInterfaceStore() {
	return createReduxStore( 'core/interface', {
		reducer: ( state: any = { activeArea: null }, action: any ) =>
			action.type === 'ENABLE_AREA' ? { activeArea: action.area } : state,
		actions: {
			enableComplementaryArea: ( scope: string, area: string ) => ( {
				type: 'ENABLE_AREA',
				area,
			} ),
		},
		selectors: {
			getActiveComplementaryArea: ( state: any ) => state.activeArea,
		},
	} );
}

// The post being edited, as far as the provider needs to know it.
function createStubPostStore( postId: number ) {
	return createReduxStore( 'core/editor', {
		reducer: ( state = {} ) => state,
		selectors: {
			getCurrentPostId: () => postId,
			getCurrentPostType: () => 'post',
		},
	} );
}

describe( 'rejectSuggestion (block-move)', () => {
	const PARAGRAPH = 'core/test-move-paragraph';
	const GROUP = 'core/test-move-group';

	beforeAll( () => {
		registerBlockType( PARAGRAPH, {
			apiVersion: 3,
			attributes: {
				content: { type: 'string', default: '' },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Move Paragraph',
		} );
		registerBlockType( GROUP, {
			apiVersion: 3,
			attributes: {
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'design',
			title: 'Test Move Group',
		} );
	} );

	afterAll( () => {
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	/*
	 * The provider persists lifecycle updates through core-data's
	 * `saveEntityRecord`. A stub registered under the same store name keeps
	 * the reject flow synchronous and network-free — the assertions here are
	 * about the block tree, not the REST round-trip.
	 */
	function createStubCoreStore() {
		return createReduxStore( 'core', {
			reducer: ( state = {} ) => state,
			actions: {
				saveEntityRecord: () => ( { type: 'SAVE_ENTITY_RECORD' } ),
			},
			selectors: {
				getEditedEntityRecord: () => null,
				getEntityRecord: () => null,
				getCurrentUser: () => null,
			},
		} );
	}

	function setup( initialBlocks: any[] ) {
		const registry = createRegistry();
		registry.register( noticesStore );
		registry.register( blockEditorStore );
		registry.register( createStubCoreStore() );
		registry.register( createStubInterfaceStore() );
		registry.dispatch( blockEditorStore ).resetBlocks( initialBlocks );

		let providerHandle: ReturnType< typeof useSuggestionsProvider >;
		function CaptureProvider() {
			providerHandle = useSuggestionsProvider();
			return null;
		}

		render(
			<RegistryProvider value={ registry }>
				<CaptureProvider />
			</RegistryProvider>
		);

		return { registry, getProvider: () => providerHandle };
	}

	function movePayload( structuralOp: any ) {
		return {
			schemaVersion: 2,
			blockName: PARAGRAPH,
			baseRevision: null,
			operations: [ structuralOp ],
		};
	}

	it( 'restores a cross-parent move back to the original parent', async () => {
		// Current state: the block was suggested-moved from the root (index
		// 0) INTO the group. Reject must restore it to the root.
		const moved = createBlock( PARAGRAPH, {
			content: 'Moved',
			metadata: {
				noteId: [ 1 ],
				suggestion: { type: 'pending-move' },
			},
		} );
		const sibling = createBlock( PARAGRAPH, { content: 'Sibling' } );
		const group = createBlock( GROUP, {}, [
			createBlock( PARAGRAPH, { content: 'Child' } ),
			moved,
		] );

		const { registry, getProvider } = setup( [ sibling, group ] );

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 1,
				clientId: moved.clientId,
				payload: movePayload( {
					type: 'block-move',
					clientId: moved.clientId,
					blockName: PARAGRAPH,
					fromParentClientId: null,
					fromIndex: 0,
					toParentClientId: group.clientId,
				} ),
			} );
		} );

		const blockEditor = registry.select( blockEditorStore );
		// The block is back at the ROOT (its original parent), not stuck
		// inside the group. Before the fix, `moveBlockToPosition` received
		// the original parent as both from- and to-root, missed the block in
		// the destination parent, and silently left the tree unchanged.
		expect( blockEditor.getBlockRootClientId( moved.clientId ) || '' ).toBe(
			''
		);
		expect( blockEditor.getBlockIndex( moved.clientId ) ).toBe( 0 );
		// The pending-move marker is cleared.
		expect(
			blockEditor.getBlockAttributes( moved.clientId )?.metadata
				?.suggestion
		).toBeUndefined();
	} );

	it( 'restores a same-parent move back to its original index', async () => {
		const a = createBlock( PARAGRAPH, { content: 'A' } );
		const moved = createBlock( PARAGRAPH, {
			content: 'Moved',
			metadata: {
				noteId: [ 2 ],
				suggestion: { type: 'pending-move' },
			},
		} );
		const b = createBlock( PARAGRAPH, { content: 'B' } );

		// Current order: [A, B, Moved] — the block was suggested-moved from
		// index 0 to the end of the root.
		const { registry, getProvider } = setup( [ a, b, moved ] );

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 2,
				clientId: moved.clientId,
				payload: movePayload( {
					type: 'block-move',
					clientId: moved.clientId,
					blockName: PARAGRAPH,
					fromParentClientId: null,
					fromIndex: 0,
					toParentClientId: null,
				} ),
			} );
		} );

		const blockEditor = registry.select( blockEditorStore );
		expect( blockEditor.getBlockIndex( moved.clientId ) ).toBe( 0 );
		expect( blockEditor.getBlockRootClientId( moved.clientId ) || '' ).toBe(
			''
		);
	} );

	it( 'restores a nested same-parent move after a reload regenerated the ids', async () => {
		const first = createBlock( PARAGRAPH, { content: 'First' } );
		const moved = createBlock( PARAGRAPH, {
			content: 'Moved',
			metadata: {
				noteId: [ 3 ],
				suggestion: { type: 'pending-move' },
			},
		} );
		// Current order inside the group: [First, Moved]; the block was
		// suggested-moved from index 0 in an earlier session.
		const group = createBlock( GROUP, {}, [ first, moved ] );

		const { registry, getProvider } = setup( [ group ] );

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 3,
				clientId: moved.clientId,
				payload: movePayload( {
					type: 'block-move',
					clientId: moved.clientId,
					blockName: PARAGRAPH,
					// The group's id from the session that recorded the move.
					fromParentClientId: 'previous-session-group',
					fromIndex: 0,
					toParentClientId: 'previous-session-group',
				} ),
			} );
		} );

		const blockEditor = registry.select( blockEditorStore );
		expect( blockEditor.getBlockRootClientId( moved.clientId ) ).toBe(
			group.clientId
		);
		expect( blockEditor.getBlockIndex( moved.clientId ) ).toBe( 0 );
	} );

	it( 'leaves a cross-parent move in place when a reload lost the parent it came from', async () => {
		const moved = createBlock( PARAGRAPH, {
			content: 'Moved',
			metadata: {
				noteId: [ 4 ],
				suggestion: { type: 'pending-move' },
			},
		} );
		// The block was suggested-moved into the group from another one in
		// an earlier session, and that one cannot be told from its id now.
		const group = createBlock( GROUP, {}, [
			createBlock( PARAGRAPH, { content: 'First' } ),
			createBlock( PARAGRAPH, { content: 'Second' } ),
			moved,
		] );
		const other = createBlock( GROUP, {}, [
			createBlock( PARAGRAPH, { content: 'Other' } ),
		] );

		const { registry, getProvider } = setup( [ other, group ] );

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 4,
				clientId: moved.clientId,
				payload: movePayload( {
					type: 'block-move',
					clientId: moved.clientId,
					blockName: PARAGRAPH,
					fromParentClientId: 'previous-session-other',
					fromIndex: 0,
					toParentClientId: 'previous-session-group',
				} ),
			} );
		} );

		const blockEditor = registry.select( blockEditorStore );
		// `fromIndex` counts in the lost parent: used here it would put the
		// block first in a list it was never first in.
		expect( blockEditor.getBlockRootClientId( moved.clientId ) ).toBe(
			group.clientId
		);
		expect( blockEditor.getBlockIndex( moved.clientId ) ).toBe( 2 );
		expect(
			blockEditor.getBlockAttributes( moved.clientId )?.metadata
				?.suggestion
		).toBeUndefined();
	} );
} );

describe( 'attribute proposals on the block marker', () => {
	const PARAGRAPH = 'core/test-proposal-paragraph';

	beforeAll( () => {
		registerSuggestionFormat();
		registerBlockType( PARAGRAPH, {
			apiVersion: 3,
			attributes: {
				content: { type: 'string', default: '' },
				level: { type: 'number', default: 2 },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Proposal Paragraph',
		} );
	} );

	afterAll( () => {
		unregisterSuggestionFormats();
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	function setup( initialBlocks: any[] ) {
		const registry = createRegistry();
		registry.register( noticesStore );
		registry.register( blockEditorStore );
		registry.register(
			createReduxStore( 'core', {
				reducer: ( state = {} ) => state,
				actions: {
					saveEntityRecord: () => ( { type: 'SAVE_ENTITY_RECORD' } ),
				},
				selectors: {
					getEditedEntityRecord: () => null,
					getEntityRecord: () => null,
					getCurrentUser: () => null,
				},
			} )
		);
		registry.register( createStubInterfaceStore() );
		registry.dispatch( blockEditorStore ).resetBlocks( initialBlocks );

		let providerHandle: ReturnType< typeof useSuggestionsProvider >;
		function Capture() {
			providerHandle = useSuggestionsProvider();
			return null;
		}

		render(
			<RegistryProvider value={ registry }>
				<SuggestionSessionProvider>
					<Capture />
				</SuggestionSessionProvider>
			</RegistryProvider>
		);

		return { registry, getProvider: () => providerHandle };
	}

	const attrs = ( registry: any, clientId: string ) =>
		attributesOf( registry, clientId );

	function levelPayload() {
		return {
			schemaVersion: 2,
			blockName: PARAGRAPH,
			baseRevision: null,
			operations: [
				{
					type: 'attribute-set',
					attribute: 'level',
					before: 2,
					after: 3,
				},
			],
		};
	}

	const proposedLevel = ( extra: Record< string, any > = {} ) =>
		createBlock( PARAGRAPH, {
			content: 'Hello',
			level: 2,
			metadata: {
				noteId: [ 42 ],
				suggestion: {
					type: 'pending-attributes',
					commentId: 42,
					after: { level: 3 },
				},
				...extra,
			},
		} );

	it( 'apply lands the proposal on the block and clears the marker in one update', async () => {
		const block = proposedLevel();
		const { registry, getProvider } = setup( [ block ] );

		await act( async () => {
			await getProvider().applySuggestion( {
				commentId: 42,
				clientId: block.clientId,
				payload: levelPayload(),
			} );
		} );

		const after = attrs( registry, block.clientId );
		expect( after.level ).toBe( 3 );
		expect( after.metadata.suggestion ).toBeUndefined();
		expect( after.metadata.noteId ).toEqual( [ 42 ] );
		expect(
			getSuggestionsResolvedThisSession( registry ).has( '42' )
		).toBe( true );
	} );

	it( 'reject drops the proposal and leaves the live block alone', async () => {
		const block = proposedLevel();
		const { registry, getProvider } = setup( [ block ] );

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 42,
				clientId: block.clientId,
				payload: levelPayload(),
			} );
		} );

		const after = attrs( registry, block.clientId );
		expect( after.level ).toBe( 2 );
		expect( after.metadata.suggestion ).toBeUndefined();
		expect(
			getSuggestionsResolvedThisSession( registry ).has( '42' )
		).toBe( true );
	} );

	it( 'reject drops the proposal as a persistent change, so it is an undo level', async () => {
		const block = proposedLevel();
		const { registry, getProvider } = setup( [ block ] );

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 42,
				clientId: block.clientId,
				payload: levelPayload(),
			} );
		} );

		expect(
			attrs( registry, block.clientId ).metadata.suggestion
		).toBeUndefined();
		expect(
			registry
				.select( blockEditorStore )
				.__unstableGetLastBlockChangeHistoryMode()
		).toBe( 'persistent' );
	} );

	it( 'reject drops a nested proposal as a persistent change too', async () => {
		const block = createBlock( PARAGRAPH, {
			content: 'Hello',
			level: 2,
			metadata: {
				noteId: [ 42, 43 ],
				suggestion: {
					type: 'pending-attributes',
					commentId: 42,
					authorId: 2,
					after: { level: 3 },
					nested: [
						{
							type: 'pending-attributes',
							commentId: 43,
							authorId: 3,
							after: { level: 4 },
						},
					],
				},
			},
		} );
		const { registry, getProvider } = setup( [ block ] );

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 43,
				clientId: block.clientId,
				payload: levelPayload(),
			} );
		} );

		const marker = attrs( registry, block.clientId ).metadata.suggestion;
		expect( marker.commentId ).toBe( 42 );
		expect( marker.nested ).toBeUndefined();
		expect(
			registry
				.select( blockEditorStore )
				.__unstableGetLastBlockChangeHistoryMode()
		).toBe( 'persistent' );
	} );

	it( 'an inline decision leaves a co-resident attribute proposal in place', async () => {
		const block = createBlock( PARAGRAPH, {
			level: 2,
			metadata: {
				noteId: [ 9, 42 ],
				suggestion: {
					type: 'pending-attributes',
					commentId: 42,
					after: { level: 3 },
				},
			},
		} );
		const { registry, getProvider } = setup( [ block ] );
		// Write the marked value directly so the attribute is a real
		// RichTextData (as in the editor), bypassing string sanitization.
		act( () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( block.clientId, {
					content: RichTextData.fromHTMLString(
						'Hello <mark class="wp-suggestion-add" data-suggestion-id="9" data-suggestion-type="add">world</mark>'
					),
				} );
		} );

		await act( async () => {
			await getProvider().applySuggestion( {
				commentId: 9,
				clientId: block.clientId,
				payload: {
					schemaVersion: 2,
					blockName: PARAGRAPH,
					baseRevision: null,
					operations: [
						{
							type: 'inline-suggestion',
							attribute: 'content',
							suggestionType: 'add',
						},
					],
				},
			} );
		} );

		const after = attrs( registry, block.clientId );
		expect( String( after.content ) ).toBe( 'Hello world' );
		expect( after.metadata.suggestion.after ).toEqual( { level: 3 } );
	} );

	it( 'rejecting a move also drops the proposal that rode on it, since the note carried both', async () => {
		const a = createBlock( PARAGRAPH, { content: 'A' } );
		const moved = createBlock( PARAGRAPH, {
			content: 'Moved',
			level: 2,
			metadata: {
				noteId: [ 5 ],
				suggestion: {
					type: 'pending-move',
					authorId: 4,
					commentId: 5,
					fromIndex: 0,
					after: { level: 3 },
				},
			},
		} );
		// Current order: [A, Moved]; the block was moved from index 0.
		const { registry, getProvider } = setup( [ a, moved ] );

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 5,
				clientId: moved.clientId,
				payload: {
					schemaVersion: 2,
					blockName: PARAGRAPH,
					baseRevision: null,
					operations: [
						{
							type: 'block-move',
							clientId: moved.clientId,
							blockName: PARAGRAPH,
							fromParentClientId: null,
							fromIndex: 0,
							toParentClientId: null,
						},
						{
							type: 'attribute-set',
							attribute: 'level',
							before: 2,
							after: 3,
						},
					],
				},
			} );
		} );

		const blockEditor = registry.select( blockEditorStore );
		expect( blockEditor.getBlockIndex( moved.clientId ) ).toBe( 0 );
		const after = attrs( registry, moved.clientId );
		expect( after.level ).toBe( 2 );
		expect( after.metadata.suggestion ).toBeUndefined();
	} );
} );

describe( 'rejectSuggestion (inline marker)', () => {
	const PARAGRAPH = 'core/test-inline-paragraph';

	beforeAll( () => {
		registerSuggestionFormat();
		registerBlockType( PARAGRAPH, {
			apiVersion: 3,
			attributes: {
				content: { type: 'string', default: '' },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Inline Paragraph',
		} );
	} );

	afterAll( () => {
		unregisterSuggestionFormats();
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	/*
	 * Stub core store whose `saveEntityRecord` is a thunk that resolves or
	 * rejects on demand, so the comment-status round-trip can be failed
	 * deterministically.
	 */
	function createStubCoreStore( { failSave }: { failSave?: boolean } ) {
		return createReduxStore( 'core', {
			reducer: ( state = {} ) => state,
			actions: {
				saveEntityRecord: () => async () => {
					if ( failSave ) {
						throw new Error( 'save failed' );
					}
					return { id: 9 };
				},
			},
			selectors: {
				getEditedEntityRecord: () => null,
				getEntityRecord: () => null,
				getCurrentUser: () => null,
			},
		} );
	}

	function setup( { failSave = false } = {} ) {
		const registry = createRegistry();
		registry.register( noticesStore );
		registry.register( blockEditorStore );
		registry.register( createStubCoreStore( { failSave } ) );
		registry.register( createStubInterfaceStore() );

		const block = createBlock( PARAGRAPH );
		registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );
		// Write the marked value directly so the attribute is a real
		// RichTextData (as in the editor), bypassing string sanitization.
		const markedValue = RichTextData.fromHTMLString(
			'Hello <mark class="wp-suggestion-add" data-suggestion-id="9" data-suggestion-type="add">world</mark>'
		);
		registry
			.dispatch( blockEditorStore )
			.updateBlockAttributes( block.clientId, {
				content: markedValue,
			} );

		let providerHandle: ReturnType< typeof useSuggestionsProvider >;
		function CaptureProvider() {
			providerHandle = useSuggestionsProvider();
			return null;
		}

		render(
			<RegistryProvider value={ registry }>
				<CaptureProvider />
			</RegistryProvider>
		);

		return { registry, block, getProvider: () => providerHandle };
	}

	const inlinePayload = {
		schemaVersion: 2,
		blockName: PARAGRAPH,
		baseRevision: null,
		operations: [
			{
				type: 'inline-suggestion',
				attribute: 'content',
				suggestionType: 'add',
			},
		],
	};

	it( 'strips the marker and its text when the status save succeeds', async () => {
		const { registry, block, getProvider } = setup();

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 9,
				clientId: block.clientId,
				payload: inlinePayload,
			} );
		} );

		const content = attributesOf( registry, block.clientId )?.content;
		expect( content.toHTMLString() ).toBe( 'Hello ' );
	} );

	it( 'rolls the attribute back when the status save fails', async () => {
		// Before the fix, reject rewrote the attribute BEFORE the comment
		// save; a server failure then left the marker stripped from content
		// while the comment stayed unresolved ('hold') — the suggestion
		// silently vanished for every viewer but still counted as pending.
		const { registry, block, getProvider } = setup( { failSave: true } );
		const before = attributesOf(
			registry,
			block.clientId
		)?.content.toHTMLString();

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 9,
				clientId: block.clientId,
				payload: inlinePayload,
			} );
		} );

		const content = attributesOf( registry, block.clientId )?.content;
		// The marker (and its proposed text) is restored.
		expect( content.toHTMLString() ).toBe( before );
		expect( content.toHTMLString() ).toContain( 'data-suggestion-id="9"' );
		// And the failure is surfaced.
		const notices = registry.select( noticesStore ).getNotices();
		expect( notices.some( ( notice ) => notice.status === 'error' ) ).toBe(
			true
		);
	} );
} );

describe( 'inline decisions find the marker by its id', () => {
	const PARAGRAPH = 'core/test-located-paragraph';
	const MARKED =
		'Hello <mark class="wp-suggestion-add" data-suggestion-id="9" data-suggestion-type="add">world</mark>';

	beforeAll( () => {
		registerSuggestionFormat();
		registerBlockType( PARAGRAPH, {
			apiVersion: 3,
			attributes: {
				content: { type: 'rich-text', source: 'rich-text' },
				citation: { type: 'rich-text', source: 'rich-text' },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Located Paragraph',
		} );
	} );

	afterAll( () => {
		unregisterSuggestionFormats();
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	// `onSave` runs while a note request is out.
	function setup( blocks: any[], onSave?: ( registry: any ) => void ) {
		const registry = createRegistry();
		const saved: any[] = [];
		registry.register( noticesStore );
		registry.register( blockEditorStore );
		registry.register(
			createReduxStore( 'core', {
				reducer: ( state = {} ) => state,
				actions: {
					saveEntityRecord:
						( _kind: string, _name: string, record: any ) =>
						async () => {
							saved.push( record );
							if ( saved.length === 1 ) {
								onSave?.( registry );
							}
							return { id: 9 };
						},
				},
				selectors: {
					getEditedEntityRecord: () => null,
					getEntityRecord: () => null,
					getCurrentUser: () => null,
				},
			} )
		);
		registry.register( createStubInterfaceStore() );
		registry.dispatch( blockEditorStore ).resetBlocks( blocks );

		let providerHandle: ReturnType< typeof useSuggestionsProvider >;
		function CaptureProvider() {
			providerHandle = useSuggestionsProvider();
			return null;
		}

		render(
			<RegistryProvider value={ registry }>
				<CaptureProvider />
			</RegistryProvider>
		);

		return { registry, saved, getProvider: () => providerHandle };
	}

	const rich = ( html: string ) => RichTextData.fromHTMLString( html );
	const payload = {
		schemaVersion: 2,
		blockName: PARAGRAPH,
		baseRevision: null,
		operations: [
			{
				type: 'inline-suggestion',
				attribute: 'content',
				suggestionType: 'add',
			},
		],
	};

	it( 'applies a suggestion whose block has no link to the note', async () => {
		// A transform drops `metadata.noteId` and keeps the marked text.
		const block = createBlock( PARAGRAPH, { content: rich( MARKED ) } );
		const { registry, getProvider } = setup( [ block ] );

		await act( async () => {
			await getProvider().applySuggestion( { commentId: 9, payload } );
		} );

		expect(
			attributesOf( registry, block.clientId ).content.toHTMLString()
		).toBe( 'Hello world' );
	} );

	it( 'rejects a suggestion whose marker moved into another block', async () => {
		// The link stays on one block while a merge carries the marked
		// text into another.
		const holder = createBlock( PARAGRAPH, { content: rich( MARKED ) } );
		const linked = createBlock( PARAGRAPH, {
			content: rich( 'Plain' ),
			metadata: { noteId: [ 9 ] },
		} );
		const { registry, getProvider } = setup( [ holder, linked ] );

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 9,
				clientId: linked.clientId,
				payload,
			} );
		} );

		expect(
			attributesOf( registry, holder.clientId ).content.toHTMLString()
		).toBe( 'Hello ' );
		expect(
			attributesOf( registry, linked.clientId ).content.toHTMLString()
		).toBe( 'Plain' );
	} );

	it( 'follows a marker that moves while the decision is saved', async () => {
		const from = createBlock( PARAGRAPH, { content: rich( MARKED ) } );
		const to = createBlock( PARAGRAPH, { content: rich( 'Plain' ) } );
		const { registry, getProvider } = setup(
			[ from, to ],
			( { dispatch } ) => {
				dispatch( blockEditorStore ).updateBlockAttributes(
					from.clientId,
					{
						content: rich( 'Hello ' ),
					}
				);
				dispatch( blockEditorStore ).updateBlockAttributes(
					to.clientId,
					{
						content: rich( MARKED ),
					}
				);
			}
		);

		await act( async () => {
			await getProvider().applySuggestion( {
				commentId: 9,
				clientId: from.clientId,
				payload,
			} );
		} );

		expect(
			attributesOf( registry, to.clientId ).content.toHTMLString()
		).toBe( 'Hello world' );
	} );

	it( 'does not report an accept whose marker went meanwhile', async () => {
		const block = createBlock( PARAGRAPH, { content: rich( MARKED ) } );
		const { registry, saved, getProvider } = setup(
			[ block ],
			( { dispatch } ) =>
				dispatch( blockEditorStore ).updateBlockAttributes(
					block.clientId,
					{ content: rich( 'Hello ' ) }
				)
		);

		await act( async () => {
			await getProvider().applySuggestion( { commentId: 9, payload } );
		} );

		// The note awaits a decision again.
		expect( saved ).toHaveLength( 2 );
		expect( saved[ 1 ].meta._wp_suggestion_status ).toBe( 'pending' );
		const notices = registry.select( noticesStore ).getNotices();
		expect( notices.map( ( { status }: any ) => status ) ).toEqual( [
			'error',
		] );
	} );

	it( 'applies a suggestion whose marker is in another attribute', async () => {
		const block = createBlock( PARAGRAPH, {
			content: rich( 'Plain' ),
			citation: rich( MARKED ),
			metadata: { noteId: [ 9 ] },
		} );
		const { registry, getProvider } = setup( [ block ] );

		await act( async () => {
			await getProvider().applySuggestion( {
				commentId: 9,
				clientId: block.clientId,
				payload,
			} );
		} );

		const attributes = attributesOf( registry, block.clientId );
		expect( attributes.citation.toHTMLString() ).toBe( 'Hello world' );
		expect( attributes.content.toHTMLString() ).toBe( 'Plain' );
	} );
} );

describe( 'decision failures leave the block tree untouched', () => {
	const PARAGRAPH = 'core/test-failure-paragraph';

	beforeAll( () => {
		registerBlockType( PARAGRAPH, {
			apiVersion: 3,
			attributes: {
				content: { type: 'string', default: '' },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Failure Paragraph',
		} );
	} );

	afterAll( () => {
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	// Same stub as the block-move suite, except the lifecycle write rejects
	// the way a dropped connection or a concurrently trashed note would.
	function createFailingCoreStore() {
		return createReduxStore( 'core', {
			reducer: ( state = {} ) => state,
			actions: {
				saveEntityRecord: () => () => {
					throw new Error( 'Network error' );
				},
			},
			selectors: {
				getEditedEntityRecord: () => null,
				getEntityRecord: () => null,
				getCurrentUser: () => null,
			},
		} );
	}

	function setup( initialBlocks: any[] ) {
		const registry = createRegistry();
		registry.register( noticesStore );
		registry.register( blockEditorStore );
		registry.register( createFailingCoreStore() );
		registry.register( createStubInterfaceStore() );
		registry.dispatch( blockEditorStore ).resetBlocks( initialBlocks );

		let providerHandle: ReturnType< typeof useSuggestionsProvider >;
		function CaptureProvider() {
			providerHandle = useSuggestionsProvider();
			return null;
		}

		render(
			<RegistryProvider value={ registry }>
				<CaptureProvider />
			</RegistryProvider>
		);

		return { registry, getProvider: () => providerHandle };
	}

	it( 'keeps the block when applying a block-remove suggestion fails', async () => {
		const target = createBlock( PARAGRAPH, {
			content: 'Doomed',
			metadata: {
				noteId: [ 7 ],
				suggestion: { type: 'pending-remove' },
			},
		} );
		const { registry, getProvider } = setup( [ target ] );

		await act( async () => {
			await getProvider().applySuggestion( {
				commentId: 7,
				clientId: target.clientId,
				payload: {
					schemaVersion: 2,
					blockName: PARAGRAPH,
					baseRevision: null,
					operations: [
						{
							type: 'block-remove',
							clientId: target.clientId,
							blockName: PARAGRAPH,
						},
					],
				},
			} );
		} );

		const blockEditor = registry.select( blockEditorStore );
		// The block survives, marker intact, so the still-pending note can
		// be applied or rejected again once the server is reachable.
		expect( blockEditor.getBlock( target.clientId ) ).not.toBeNull();
		expect(
			(
				blockEditor.getBlockAttributes( target.clientId )?.metadata
					?.suggestion as { type?: string } | undefined
			 )?.type
		).toBe( 'pending-remove' );
		expect(
			registry
				.select( noticesStore )
				.getNotices()
				.some( ( notice ) => notice.status === 'error' )
		).toBe( true );
	} );

	it( 'keeps a block name when accepting its reset fails', async () => {
		const target = createBlock( PARAGRAPH, {
			content: 'Hi',
			metadata: {
				noteId: [ 9 ],
				name: 'Hero',
				suggestion: {
					type: 'pending-attributes',
					commentId: 9,
					after: { metadata: { name: null } },
				},
			},
		} );
		const before = target.attributes.metadata;
		const { registry, getProvider } = setup( [ target ] );

		await act( async () => {
			await getProvider().applySuggestion( {
				commentId: 9,
				clientId: target.clientId,
				payload: {
					schemaVersion: 2,
					blockName: PARAGRAPH,
					baseRevision: null,
					operations: [
						{
							type: 'attribute-set',
							attribute: 'metadata',
							before: { name: 'Hero' },
							after: { name: null },
						},
					],
				},
			} );
		} );

		expect(
			registry
				.select( blockEditorStore )
				.getBlockAttributes( target.clientId )?.metadata
		).toEqual( before );
	} );

	it( 'leaves a moved block in place when rejecting fails', async () => {
		const a = createBlock( PARAGRAPH, { content: 'A' } );
		const moved = createBlock( PARAGRAPH, {
			content: 'Moved',
			metadata: {
				noteId: [ 8 ],
				suggestion: { type: 'pending-move' },
			},
		} );
		// Current order is [ A, Moved ]; the suggestion moved it from index 0.
		const { registry, getProvider } = setup( [ a, moved ] );

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 8,
				clientId: moved.clientId,
				payload: {
					schemaVersion: 2,
					blockName: PARAGRAPH,
					baseRevision: null,
					operations: [
						{
							type: 'block-move',
							clientId: moved.clientId,
							blockName: PARAGRAPH,
							fromParentClientId: null,
							fromIndex: 0,
							toParentClientId: null,
						},
					],
				},
			} );
		} );

		const blockEditor = registry.select( blockEditorStore );
		// No half-rejected state: the block stays at its suggested position
		// with the marker still on it.
		expect( blockEditor.getBlockIndex( moved.clientId ) ).toBe( 1 );
		expect(
			(
				blockEditor.getBlockAttributes( moved.clientId )?.metadata
					?.suggestion as { type?: string } | undefined
			 )?.type
		).toBe( 'pending-move' );
	} );
} );

describe( 'createSuggestion (sidebar)', () => {
	const PARAGRAPH = 'core/test-sidebar-paragraph';
	const ALL_NOTES_SIDEBAR = 'edit-post/collab-history-sidebar';

	beforeAll( () => {
		registerBlockType( PARAGRAPH, {
			apiVersion: 3,
			attributes: {
				content: { type: 'string', default: '' },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Sidebar Paragraph',
		} );
	} );

	afterAll( () => {
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	/*
	 * Store stubs registered under the production store names so the
	 * provider's descriptor-based lookups resolve to them. `saveEntityRecord`
	 * returns a record with an id so the post-save branch (metadata linkage
	 * and the sidebar switch) runs.
	 */
	function createStubCoreStore() {
		return createReduxStore( 'core', {
			reducer: ( state = {} ) => state,
			actions: {
				saveEntityRecord: () => () => ( { id: 123 } ),
			},
			selectors: {
				getEditedEntityRecord: () => null,
				getEntityRecord: () => null,
				getCurrentUser: () => null,
			},
		} );
	}

	function createStubEditorStore() {
		return createReduxStore( 'core/editor', {
			reducer: ( state = {} ) => state,
			selectors: {
				getCurrentPostId: () => 42,
				getCurrentPostType: () => 'post',
			},
		} );
	}

	function setup( { activeArea }: { activeArea?: string | null } ) {
		const registry = createRegistry();
		registry.register( noticesStore );
		registry.register( blockEditorStore );
		registry.register( createStubCoreStore() );
		registry.register( createStubEditorStore() );
		const interfaceStub = createStubInterfaceStore();
		registry.register( interfaceStub );
		if ( activeArea ) {
			registry
				.dispatch( interfaceStub )
				.enableComplementaryArea( 'core', activeArea );
		}

		const block = createBlock( PARAGRAPH, { content: 'Hello' } );
		registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );

		let providerHandle: ReturnType< typeof useSuggestionsProvider >;
		function CaptureProvider() {
			providerHandle = useSuggestionsProvider();
			return null;
		}

		render(
			<RegistryProvider value={ registry }>
				<CaptureProvider />
			</RegistryProvider>
		);

		return { registry, block, getProvider: () => providerHandle };
	}

	async function createAttributeSuggestion( getProvider: any, block: any ) {
		await act( async () => {
			await getProvider().createSuggestion( {
				clientId: block.clientId,
				blockName: PARAGRAPH,
				operations: [
					{
						type: 'attribute-set',
						attribute: 'content',
						value: 'Hello world',
						baseline: 'Hello',
					},
				],
			} );
		} );
	}

	it( 'leaves an open non-notes sidebar in place', async () => {
		const { registry, block, getProvider } = setup( {
			activeArea: 'edit-post/document',
		} );

		await createAttributeSuggestion( getProvider, block );

		expect(
			registry
				.select( 'core/interface' )
				.getActiveComplementaryArea( 'core' )
		).toBe( 'edit-post/document' );
	} );

	it( 'leaves a closed sidebar closed', async () => {
		const { registry, block, getProvider } = setup( {
			activeArea: null,
		} );

		await createAttributeSuggestion( getProvider, block );

		expect(
			registry
				.select( 'core/interface' )
				.getActiveComplementaryArea( 'core' )
		).toBe( null );
	} );

	it( 'leaves an already-open notes sidebar in place', async () => {
		const { registry, block, getProvider } = setup( {
			activeArea: ALL_NOTES_SIDEBAR,
		} );

		await createAttributeSuggestion( getProvider, block );

		expect(
			registry
				.select( 'core/interface' )
				.getActiveComplementaryArea( 'core' )
		).toBe( ALL_NOTES_SIDEBAR );
	} );
} );

describe( 'grouped structural decisions (block replacement)', () => {
	const PARAGRAPH = 'core/test-group-paragraph';
	const QUOTE = 'core/test-group-quote';
	const GROUP_ID = 'sg-test-1';

	beforeAll( () => {
		for ( const [ name, title ] of [
			[ PARAGRAPH, 'Test Group Paragraph' ],
			[ QUOTE, 'Test Group Quote' ],
		] ) {
			registerBlockType( name, {
				apiVersion: 3,
				attributes: {
					content: { type: 'string', default: '' },
					metadata: { type: 'object' },
				},
				save: () => null,
				category: 'text',
				title,
			} );
		}
	} );

	afterAll( () => {
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	function payloadFor( op: any ) {
		return {
			schemaVersion: 2,
			blockName: op.blockName,
			baseRevision: null,
			operations: [ op ],
		};
	}

	/**
	 * Stub core store whose `getEntityRecord` serves the two suggestion
	 * comments the group is made of, and which records every
	 * `saveEntityRecord` so the test can assert that BOTH notes were
	 * resolved by one decision.
	 *
	 * @param comments Comment records keyed by id.
	 * @param saves    Collector for saved records.
	 * @return Store descriptor.
	 */
	function createStubCoreStore(
		comments: Record< string, any >,
		saves: any[],
		control: { failNextSave: boolean; failSaveOf?: number }
	) {
		return createReduxStore( 'core', {
			reducer: ( state = {} ) => state,
			actions: {
				saveEntityRecord:
					( kind: any, name: any, record: any ) =>
					( { dispatch }: { dispatch: any } ) => {
						if (
							control.failNextSave ||
							control.failSaveOf === record.id
						) {
							control.failNextSave = false;
							throw new Error( 'Server rejected the update.' );
						}
						saves.push( record );
						dispatch( { type: 'SAVE_ENTITY_RECORD' } );
						return record;
					},
			},
			selectors: {
				getEditedEntityRecord: () => null,
				getEntityRecord: (
					state: any,
					kind: any,
					name: any,
					id: any
				) => comments[ id ] ?? null,
				getCurrentUser: () => null,
			},
		} );
	}

	function setup() {
		const removed = createBlock( PARAGRAPH, {
			content: 'Original',
			metadata: {
				suggestion: { type: 'pending-remove', groupId: GROUP_ID },
				noteId: [ 11 ],
			},
		} );
		const inserted = createBlock( QUOTE, {
			content: 'Original',
			metadata: {
				suggestion: { type: 'pending-insert', groupId: GROUP_ID },
				noteId: [ 12 ],
			},
		} );

		const removeOp = {
			type: 'block-remove',
			clientId: removed.clientId,
			blockName: PARAGRAPH,
			groupId: GROUP_ID,
		};
		const insertOp = {
			type: 'block-insert-after',
			clientId: inserted.clientId,
			blockName: QUOTE,
			anchorClientId: removed.clientId,
			parentClientId: null,
			groupId: GROUP_ID,
		};

		const comments = {
			11: {
				id: 11,
				meta: {
					_wp_suggestion: JSON.stringify( payloadFor( removeOp ) ),
				},
			},
			12: {
				id: 12,
				meta: {
					_wp_suggestion: JSON.stringify( payloadFor( insertOp ) ),
				},
			},
		};
		const saves: any[] = [];
		const control: { failNextSave: boolean; failSaveOf?: number } = {
			failNextSave: false,
		};

		const registry = createRegistry();
		registry.register( noticesStore );
		registry.register( blockEditorStore );
		registry.register( createStubCoreStore( comments, saves, control ) );
		registry.register( createStubInterfaceStore() );
		registry
			.dispatch( blockEditorStore )
			.resetBlocks( [ removed, inserted ] );

		let providerHandle: ReturnType< typeof useSuggestionsProvider >;
		function CaptureProvider() {
			providerHandle = useSuggestionsProvider();
			return null;
		}
		render(
			<RegistryProvider value={ registry }>
				<CaptureProvider />
			</RegistryProvider>
		);

		return {
			registry,
			saves,
			control,
			removed,
			inserted,
			removeOp,
			insertOp,
			payloadFor,
			getProvider: () => providerHandle,
		};
	}

	it( 'accepting the insertion half also accepts the removal half', async () => {
		const { registry, saves, removed, inserted, insertOp, getProvider } =
			setup();

		await act( async () => {
			await getProvider().applySuggestion( {
				commentId: 12,
				clientId: inserted.clientId,
				payload: payloadFor( insertOp ),
			} );
		} );

		const blockEditor = registry.select( blockEditorStore );
		// The replacement stays and loses its pending treatment...
		expect( blockEditor.getBlock( inserted.clientId ) ).toBeTruthy();
		expect(
			blockEditor.getBlockAttributes( inserted.clientId )?.metadata
				?.suggestion
		).toBeUndefined();
		// ...and the block it replaced is gone, rather than left behind as a
		// duplicate with a still-pending removal note.
		expect( blockEditor.getBlock( removed.clientId ) ).toBeFalsy();

		expect( saves.map( ( record ) => record.id ).sort() ).toEqual( [
			11, 12,
		] );
		// Provisional and still open: the post save makes it final.
		expect(
			saves.every(
				( record ) =>
					record.status === 'hold' &&
					record.meta?._wp_suggestion_status === 'applied-unsaved'
			)
		).toBe( true );
	} );

	it( 'rejecting the removal half also rejects the insertion half', async () => {
		const { registry, saves, removed, inserted, removeOp, getProvider } =
			setup();

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 11,
				clientId: removed.clientId,
				payload: payloadFor( removeOp ),
			} );
		} );

		const blockEditor = registry.select( blockEditorStore );
		// The original block stays and loses its pending treatment...
		expect( blockEditor.getBlock( removed.clientId ) ).toBeTruthy();
		expect(
			blockEditor.getBlockAttributes( removed.clientId )?.metadata
				?.suggestion
		).toBeUndefined();
		// ...and the replacement is withdrawn, rather than left in place as a
		// duplicate.
		expect( blockEditor.getBlock( inserted.clientId ) ).toBeFalsy();

		expect( saves.map( ( record ) => record.id ).sort() ).toEqual( [
			11, 12,
		] );
		expect(
			saves.every(
				( record ) =>
					record.status === 'hold' &&
					record.meta?._wp_suggestion_status === 'rejected-unsaved'
			)
		).toBe( true );
	} );

	it( 'stops the group when the first half fails to save', async () => {
		const {
			registry,
			saves,
			control,
			removed,
			inserted,
			insertOp,
			getProvider,
		} = setup();
		control.failNextSave = true;

		await act( async () => {
			await getProvider().applySuggestion( {
				commentId: 12,
				clientId: inserted.clientId,
				payload: payloadFor( insertOp ),
			} );
		} );

		const blockEditor = registry.select( blockEditorStore );
		// Neither half moved: the insertion keeps its pending treatment...
		expect(
			blockMarkerOf( blockEditor.getBlockAttributes( inserted.clientId ) )
				?.type
		).toBe( 'pending-insert' );
		// ...and the removal was never attempted, so the block is still
		// there for the user to decide on again.
		expect( blockEditor.getBlock( removed.clientId ) ).toBeTruthy();
		expect( saves ).toEqual( [] );
	} );

	it( 'does not report success when the other half fails to save', async () => {
		const { registry, control, removed, inserted, insertOp, getProvider } =
			setup();
		control.failSaveOf = 11;

		await act( async () => {
			await getProvider().applySuggestion( {
				commentId: 12,
				clientId: inserted.clientId,
				payload: payloadFor( insertOp ),
			} );
		} );

		// The removal is still there to decide on.
		expect(
			registry.select( blockEditorStore ).getBlock( removed.clientId )
		).toBeTruthy();
		expect(
			registry
				.select( noticesStore )
				.getNotices()
				.map( ( { status } ) => status )
		).toEqual( [ 'error' ] );
	} );

	it( 'leaves an ungrouped structural suggestion alone', async () => {
		const { registry, saves, removed, inserted, getProvider } = setup();

		// Same tree, but the decision is made against a payload with no
		// group id — the partner must not be dragged in.
		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 11,
				clientId: removed.clientId,
				payload: payloadFor( {
					type: 'block-remove',
					clientId: removed.clientId,
					blockName: PARAGRAPH,
				} ),
			} );
		} );

		expect(
			registry.select( blockEditorStore ).getBlock( inserted.clientId )
		).toBeTruthy();
		expect( saves.map( ( record ) => record.id ) ).toEqual( [ 11 ] );
	} );
} );

describe( 'review decisions and undo history', () => {
	const PARAGRAPH = 'core/test-decision-paragraph';

	beforeAll( () => {
		registerSuggestionFormat();
		registerBlockType( PARAGRAPH, {
			apiVersion: 3,
			attributes: {
				content: { type: 'string', default: '' },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Decision Paragraph',
		} );
	} );

	afterAll( () => {
		unregisterSuggestionFormats();
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	function setup() {
		const registry = createRegistry();
		registry.register( noticesStore );
		registry.register( blockEditorStore );
		registry.register(
			createReduxStore( 'core', {
				reducer: ( state = {} ) => state,
				actions: {
					saveEntityRecord: () => async () => ( { id: 9 } ),
				},
				selectors: {
					getEditedEntityRecord: () => null,
					getEntityRecord: () => null,
					getCurrentUser: () => null,
				},
			} )
		);
		registry.register( createStubInterfaceStore() );

		const block = createBlock( PARAGRAPH );
		registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );
		registry
			.dispatch( blockEditorStore )
			.updateBlockAttributes( block.clientId, {
				content: RichTextData.fromHTMLString(
					'Hello <mark class="wp-suggestion-add" data-suggestion-id="9" data-suggestion-type="add">world</mark>'
				),
			} );
		// Close the setup writes as a normal undo level so the assertions
		// below observe the decision's own history mode, not a leftover.
		registry
			.dispatch( blockEditorStore )
			.__unstableMarkLastChangeAsPersistent();

		let providerHandle: ReturnType< typeof useSuggestionsProvider >;
		function CaptureProvider() {
			providerHandle = useSuggestionsProvider();
			return null;
		}

		render(
			<RegistryProvider value={ registry }>
				<CaptureProvider />
			</RegistryProvider>
		);

		return { registry, block, getProvider: () => providerHandle };
	}

	const inlinePayload = {
		schemaVersion: 2,
		blockName: PARAGRAPH,
		baseRevision: null,
		operations: [
			{
				type: 'inline-suggestion',
				attribute: 'content',
				suggestionType: 'add',
			},
		],
	};

	it( 'commits an applied suggestion as a persistent change', async () => {
		const { registry, block, getProvider } = setup();

		await act( async () => {
			await getProvider().applySuggestion( {
				commentId: 9,
				clientId: block.clientId,
				payload: inlinePayload,
			} );
		} );

		// The proposed text is committed...
		expect(
			attributesOf( registry, block.clientId )?.content.toHTMLString()
		).toBe( 'Hello world' );
		/*
		 * ...as a PERSISTENT change. Hiding the decision from undo also hides
		 * it from the entity: a non-persistent block change reaches the parent
		 * through `onInput`, which never writes `content`, so the post would
		 * never go dirty and the applied text would be gone on reload. The
		 * undo half of F-18 is handled by reopening the note instead, in
		 * `SuggestionNoteGC`.
		 */
		expect(
			registry
				.select( blockEditorStore )
				.__unstableGetLastBlockChangeHistoryMode()
		).toBe( 'persistent' );
	} );

	it( 'commits a rejected suggestion as a persistent change', async () => {
		const { registry, block, getProvider } = setup();

		await act( async () => {
			await getProvider().rejectSuggestion( {
				commentId: 9,
				clientId: block.clientId,
				payload: inlinePayload,
			} );
		} );

		expect(
			attributesOf( registry, block.clientId )?.content.toHTMLString()
		).toBe( 'Hello ' );
		expect(
			registry
				.select( blockEditorStore )
				.__unstableGetLastBlockChangeHistoryMode()
		).toBe( 'persistent' );
	} );

	it( 'records a decided suggestion so its note can be reopened', async () => {
		const { registry, block, getProvider } = setup();

		await act( async () => {
			await getProvider().applySuggestion( {
				commentId: 9,
				clientId: block.clientId,
				payload: inlinePayload,
			} );
		} );

		// The note collector reads this to spot a marker an undo put back.
		expect( getSuggestionsResolvedThisSession( registry ).has( '9' ) ).toBe(
			true
		);
	} );
} );

describe( 'withdrawn suggestions and failed applies', () => {
	const PARAGRAPH = 'core/test-withdraw-paragraph';

	beforeAll( () => {
		registerBlockType( PARAGRAPH, {
			apiVersion: 3,
			attributes: {
				content: { type: 'string', default: '' },
				align: { type: 'string' },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Withdraw Paragraph',
		} );
	} );

	afterAll( () => {
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	function setup( initialBlocks: any[], { failSave = false } = {} ) {
		const registry = createRegistry();
		registry.register( noticesStore );
		registry.register( blockEditorStore );
		registry.register(
			createReduxStore( 'core', {
				reducer: ( state = {} ) => state,
				actions: {
					saveEntityRecord: () =>
						failSave
							? () => {
									throw new Error( 'Network error' );
								}
							: { type: 'SAVE_ENTITY_RECORD' },
				},
				selectors: {
					getEditedEntityRecord: () => null,
					// The withdrawn note is the current user's own.
					getEntityRecord: () => ( {
						id: 7,
						type: 'note',
						author: 1,
						post: 5,
					} ),
					getCurrentUser: () => ( { id: 1 } ),
				},
			} )
		);
		registry.register( createStubPostStore( 5 ) );
		registry.register( createStubInterfaceStore() );
		registry.dispatch( blockEditorStore ).resetBlocks( initialBlocks );

		let providerHandle: ReturnType< typeof useSuggestionsProvider >;
		function Capture() {
			providerHandle = useSuggestionsProvider();
			return null;
		}

		render(
			<RegistryProvider value={ registry }>
				<SuggestionSessionProvider>
					<Capture />
				</SuggestionSessionProvider>
			</RegistryProvider>
		);

		return { registry, getProvider: () => providerHandle };
	}

	it( 'unlinks a withdrawn suggestion from the block metadata', async () => {
		const block = createBlock( PARAGRAPH, {
			content: 'Hello',
			metadata: { name: 'Intro', noteId: [ 3, 7 ] },
		} );
		const { registry, getProvider } = setup( [ block ] );

		await act( async () => {
			await getProvider().deleteSuggestion( {
				commentId: 7,
				clientId: block.clientId,
			} );
		} );

		expect( attributesOf( registry, block.clientId )?.metadata ).toEqual( {
			name: 'Intro',
			noteId: [ 3 ],
		} );
	} );

	it( 'drops empty metadata when the withdrawn note was its only content', async () => {
		const block = createBlock( PARAGRAPH, {
			content: 'Hello',
			metadata: { noteId: [ 7 ] },
		} );
		const { registry, getProvider } = setup( [ block ] );

		await act( async () => {
			await getProvider().deleteSuggestion( {
				commentId: 7,
				clientId: block.clientId,
			} );
		} );

		expect(
			attributesOf( registry, block.clientId )?.metadata
		).toBeUndefined();
	} );

	it( 'keeps the marker proposal when applying an attribute suggestion fails', async () => {
		const block = createBlock( PARAGRAPH, {
			content: 'Hello',
			metadata: {
				noteId: [ 7 ],
				suggestion: {
					type: 'pending-attributes',
					commentId: 7,
					after: { align: 'center' },
				},
			},
		} );
		const { registry, getProvider } = setup( [ block ], {
			failSave: true,
		} );

		await act( async () => {
			await getProvider().applySuggestion( {
				commentId: 7,
				clientId: block.clientId,
				payload: {
					schemaVersion: 2,
					blockName: PARAGRAPH,
					baseRevision: null,
					operations: [
						{
							type: 'attribute-set',
							attribute: 'align',
							before: null,
							after: 'center',
						},
					],
				},
			} );
		} );

		// The block rolls back and the proposal is still pending, so the
		// marker must survive for a retry.
		const attributes = attributesOf( registry, block.clientId );
		expect( attributes?.align ).toBeUndefined();
		expect( blockMarkerOf( attributes )?.after ).toEqual( {
			align: 'center',
		} );
	} );
} );

describe( 'suggester writes to a note named by content', () => {
	const PARAGRAPH = 'core/test-owned-note-paragraph';
	const ME = 3;
	const SOMEONE_ELSE = 8;
	const POST = 5;

	beforeAll( () => {
		registerBlockType( PARAGRAPH, {
			apiVersion: 3,
			attributes: {
				content: { type: 'string', default: '' },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Owned Note Paragraph',
		} );
	} );

	afterAll( () => {
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	/*
	 * A marker's note id is whatever the content says. `note` is what
	 * core-data holds for it, or null when it holds nothing.
	 */
	function setup(
		note: Record< string, any > | null,
		currentUser: { id: number } | null = { id: ME },
		saveError: any = null
	) {
		const saved: any[] = [];
		const registry = createRegistry();
		registry.register( noticesStore );
		registry.register( blockEditorStore );
		registry.register(
			createReduxStore( 'core', {
				reducer: ( state = {} ) => state,
				actions: {
					saveEntityRecord:
						( _kind: string, _name: string, record: any ) =>
						async () => {
							if ( saveError ) {
								throw saveError;
							}
							saved.push( record );
							return record;
						},
					invalidateResolution: () => ( { type: 'NOOP' } ),
				},
				selectors: {
					getEditedEntityRecord: () => null,
					getEntityRecord: () => note,
					getCurrentUser: () => currentUser,
				},
			} )
		);
		registry.register( createStubPostStore( POST ) );
		registry.register( createStubInterfaceStore() );
		const block = createBlock( PARAGRAPH, {
			content: 'Hello',
			metadata: { noteId: [ 7 ] },
		} );
		registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );

		let providerHandle: ReturnType< typeof useSuggestionsProvider >;
		function Capture() {
			providerHandle = useSuggestionsProvider();
			return null;
		}

		render(
			<RegistryProvider value={ registry }>
				<SuggestionSessionProvider>
					<Capture />
				</SuggestionSessionProvider>
			</RegistryProvider>
		);

		return { registry, block, saved, getProvider: () => providerHandle };
	}

	const update = ( provider: ReturnType< typeof useSuggestionsProvider > ) =>
		provider.updateSuggestion( {
			commentId: 7,
			blockName: PARAGRAPH,
			operations: [
				{
					type: 'inline-suggestion',
					attribute: 'content',
					suggestionType: 'replace',
				},
			],
		} );

	it( 'updates the current user’s own note', async () => {
		const { saved, getProvider } = setup( {
			id: 7,
			type: 'note',
			author: ME,
			post: POST,
		} );

		await act( async () => {
			await update( getProvider() );
		} );

		expect( saved ).toHaveLength( 1 );
		expect( saved[ 0 ].id ).toBe( 7 );
	} );

	it( 'refuses to rewrite another user’s note', async () => {
		const { saved, getProvider } = setup( {
			id: 7,
			type: 'note',
			author: SOMEONE_ELSE,
			post: POST,
		} );

		await act( async () => {
			await expect( update( getProvider() ) ).rejects.toThrow();
		} );

		expect( saved ).toEqual( [] );
	} );

	it( 'refuses to trash another user’s note, and leaves its link', async () => {
		const { registry, block, saved, getProvider } = setup( {
			id: 7,
			type: 'note',
			author: SOMEONE_ELSE,
			post: POST,
		} );

		await act( async () => {
			await expect(
				getProvider().deleteSuggestion( {
					commentId: 7,
					clientId: block.clientId,
				} )
			).rejects.toThrow();
		} );

		expect( saved ).toEqual( [] );
		expect( attributesOf( registry, block.clientId )?.metadata ).toEqual( {
			noteId: [ 7 ],
		} );
	} );

	it( 'unlinks a note the server keeps for its replies, and says so', async () => {
		const { registry, block, getProvider } = setup(
			{ id: 7, type: 'note', author: ME, post: POST },
			{ id: ME },
			{ code: 'rest_suggestion_has_replies', data: { status: 409 } }
		);

		await act( () =>
			getProvider().deleteSuggestion( {
				commentId: 7,
				clientId: block.clientId,
			} )
		);

		expect(
			attributesOf( registry, block.clientId )?.metadata
		).toBeUndefined();
		const notices = registry.select( noticesStore ).getNotices();
		expect( notices ).toHaveLength( 1 );
		expect( notices[ 0 ].content ).toContain(
			'kept because it has replies'
		);
	} );

	it( 'refuses a note core-data does not hold', async () => {
		const { saved, getProvider } = setup( null );

		await act( async () => {
			await expect( update( getProvider() ) ).rejects.toThrow();
		} );

		expect( saved ).toEqual( [] );
	} );

	it.each( [
		[ 'on another post', { post: 123 } ],
		[ 'with no post recorded', {} ],
	] )( 'refuses a note %s', async ( _label, where ) => {
		const { saved, getProvider } = setup( {
			id: 7,
			type: 'note',
			author: ME,
			...where,
		} );

		await act( async () => {
			await expect( update( getProvider() ) ).rejects.toThrow();
		} );

		expect( saved ).toEqual( [] );
	} );

	it( 'refuses while the current user cannot be resolved', async () => {
		const { saved, getProvider } = setup(
			{ id: 7, type: 'note', author: ME, post: POST },
			null
		);

		await act( async () => {
			await expect( update( getProvider() ) ).rejects.toThrow();
		} );
		await act( async () => {
			await expect(
				getProvider().deleteSuggestion( { commentId: 7 } )
			).rejects.toThrow();
		} );

		expect( saved ).toEqual( [] );
	} );

	it( 'refuses a comment that is not a note', async () => {
		const { saved, getProvider } = setup( {
			id: 7,
			type: 'comment',
			author: ME,
			post: POST,
		} );

		await act( async () => {
			await expect(
				getProvider().deleteSuggestion( { commentId: 7 } )
			).rejects.toThrow();
		} );

		expect( saved ).toEqual( [] );
	} );
} );

describe( 'decisions record a provisional status first', () => {
	const BLOCK = 'core/test-order-paragraph';

	beforeAll( () => {
		registerSuggestionFormat();
		registerBlockType( BLOCK, {
			apiVersion: 3,
			attributes: {
				content: { type: 'string', default: '' },
				level: { type: 'number', default: 2 },
				metadata: { type: 'object' },
			},
			save: () => null,
			category: 'text',
			title: 'Test Order Paragraph',
		} );
	} );

	afterAll( () => {
		unregisterSuggestionFormats();
		getBlockTypes().forEach( ( block ) =>
			unregisterBlockType( block.name )
		);
	} );

	/**
	 * Mounts the provider over one block. Each comment save records the block
	 * as it was when the request went out, and can be made to fail.
	 *
	 * @param block    The block.
	 * @param failSave Whether the status write fails.
	 * @return Harness.
	 */
	function setup( block: any, failSave = false ) {
		const saves: Array< { record: any; attributes: any } > = [];
		const registry = createRegistry();
		registry.register( noticesStore );
		registry.register( blockEditorStore );
		registry.register(
			createReduxStore( 'core', {
				reducer: ( state = {} ) => state,
				actions: {
					saveEntityRecord:
						( kind: any, name: any, record: any ) => async () => {
							saves.push( {
								record,
								attributes: attributesOf(
									registry,
									block.clientId
								),
							} );
							if ( failSave ) {
								throw new Error( 'save failed' );
							}
							return record;
						},
				},
				selectors: {
					getEditedEntityRecord: () => null,
					getEntityRecord: () => null,
					getCurrentUser: () => null,
				},
			} )
		);
		registry.register( createStubInterfaceStore() );
		registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );

		let providerHandle: ReturnType< typeof useSuggestionsProvider >;
		function Capture() {
			providerHandle = useSuggestionsProvider();
			return null;
		}
		render(
			<RegistryProvider value={ registry }>
				<SuggestionSessionProvider>
					<Capture />
				</SuggestionSessionProvider>
			</RegistryProvider>
		);
		return {
			registry,
			saves,
			getProvider: () => providerHandle,
			attributes: () => attributesOf( registry, block.clientId ),
		};
	}

	const marked = () => {
		const block = createBlock( BLOCK, { metadata: { noteId: [ 9 ] } } );
		block.attributes.content = RichTextData.fromHTMLString(
			'Hello <mark class="wp-suggestion-add" data-suggestion-id="9" data-suggestion-type="add">world</mark>'
		);
		return block;
	};
	const inlinePayload = {
		schemaVersion: 2,
		blockName: BLOCK,
		baseRevision: null,
		operations: [
			{
				type: 'inline-suggestion',
				attribute: 'content',
				suggestionType: 'add',
			},
		],
	};
	const proposedLevel = () =>
		createBlock( BLOCK, {
			content: 'Title',
			level: 2,
			metadata: {
				noteId: [ 9 ],
				suggestion: {
					type: 'pending-attributes',
					commentId: 9,
					after: { level: 3 },
				},
			},
		} );
	const levelPayload = {
		schemaVersion: 2,
		blockName: BLOCK,
		baseRevision: null,
		operations: [
			{ type: 'attribute-set', attribute: 'level', before: 2, after: 3 },
		],
	};
	const removal = () =>
		createBlock( BLOCK, {
			content: 'Gone',
			metadata: {
				noteId: [ 9 ],
				suggestion: { type: 'pending-remove', commentId: 9 },
			},
		} );
	const removalPayload = ( clientId: string ) => ( {
		schemaVersion: 2,
		blockName: BLOCK,
		baseRevision: null,
		operations: [ { type: 'block-remove', clientId, blockName: BLOCK } ],
	} );

	it.each( [
		[ 'applySuggestion', 'applied-unsaved', 'Hello world' ],
		[ 'rejectSuggestion', 'rejected-unsaved', 'Hello ' ],
	] as const )(
		'%s writes %s while the inline marker is still in the content',
		async ( action, status, result ) => {
			const block = marked();
			const harness = setup( block );

			await act( async () => {
				await harness.getProvider()[ action ]( {
					commentId: 9,
					clientId: block.clientId,
					payload: inlinePayload,
				} );
			} );

			expect( harness.saves ).toHaveLength( 1 );
			expect( harness.saves[ 0 ].record ).toEqual( {
				id: 9,
				status: 'hold',
				meta: { _wp_suggestion_status: status },
			} );
			expect( String( harness.saves[ 0 ].attributes.content ) ).toContain(
				'data-suggestion-id="9"'
			);
			expect( String( harness.attributes().content ) ).toBe( result );
		}
	);

	it( 'writes the status before landing an attribute proposal', async () => {
		const block = proposedLevel();
		const harness = setup( block );

		await act( async () => {
			await harness.getProvider().applySuggestion( {
				commentId: 9,
				clientId: block.clientId,
				payload: levelPayload,
			} );
		} );

		expect( harness.saves[ 0 ].record.meta._wp_suggestion_status ).toBe(
			'applied-unsaved'
		);
		expect( harness.saves[ 0 ].attributes.level ).toBe( 2 );
		expect( harness.attributes().level ).toBe( 3 );
	} );

	it( 'writes the status before removing a block', async () => {
		const block = removal();
		const harness = setup( block );

		await act( async () => {
			await harness.getProvider().applySuggestion( {
				commentId: 9,
				clientId: block.clientId,
				payload: removalPayload( block.clientId ),
			} );
		} );

		expect( harness.saves[ 0 ].attributes ).toBeTruthy();
		expect( harness.attributes() ).toBeFalsy();
	} );

	it.each( [
		[ 'an inline addition', marked, () => inlinePayload ],
		[ 'an attribute proposal', proposedLevel, () => levelPayload ],
		[
			'a block removal',
			removal,
			( clientId: string ) => removalPayload( clientId ),
		],
	] as const )(
		'changes nothing when the status write for %s fails',
		async ( label, makeBlock, makePayload ) => {
			const block = makeBlock();
			const harness = setup( block, true );
			const before = harness.attributes();

			await act( async () => {
				await harness.getProvider().applySuggestion( {
					commentId: 9,
					clientId: block.clientId,
					payload: makePayload( block.clientId ) as any,
				} );
			} );

			expect( harness.attributes() ).toBe( before );
			expect(
				( harness.registry.select( noticesStore ) as any )
					.getNotices()
					.some( ( notice: any ) => notice.status === 'error' )
			).toBe( true );
		}
	);
} );
