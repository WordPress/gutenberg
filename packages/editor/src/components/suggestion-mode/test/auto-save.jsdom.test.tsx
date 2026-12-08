import {
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { render, act } from '@testing-library/react';
import apiFetch from '@wordpress/api-fetch';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { store as preferencesStore } from '@wordpress/preferences';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { createBlock, registerBlockType } from '@wordpress/blocks';
import SuggestionAutoSave, {
	operationsForBlock,
	POST_TITLE_CLIENT_ID,
} from '../auto-save';
import {
	SuggestionSessionProvider,
	useSuggestionSession,
} from '../suggestion-session';
import { postOperationsFromTitle } from '../operations';
import { store as editorStore } from '../../../store';
import { unlock } from '../../../lock-unlock';

// Attribute values are `unknown` in the store types; the tests read them
// as the blocks define them.
const attributesOf = ( registry: any, clientId: string ): any =>
	registry.select( blockEditorStore ).getBlockAttributes( clientId );

// The editor store pulls in `@wordpress/viewport`, which reads
// `window.matchMedia` while loading.
vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

// The mock factory is hoisted above the imports, so the functions it hands
// out have to be created there too.
const { createSuggestion, updateSuggestion, deleteSuggestion } = vi.hoisted(
	() => ( {
		createSuggestion: vi.fn(),
		updateSuggestion: vi.fn(),
		deleteSuggestion: vi.fn(),
	} )
);

vi.mock( import( '../provider' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		useSuggestionsProvider: () =>
			( {
				createSuggestion,
				updateSuggestion,
				deleteSuggestion,
			} ) as unknown as ReturnType<
				typeof actual.useSuggestionsProvider
			>,
	};
} );

const TEST_BLOCK = 'core/test-autosave-heading';
const POST_ID = 7;
// The signed-in user: auto-save saves nothing until one is known.
const ME = 3;

beforeAll( () => {
	// The real core-data store resolves selectors over REST, and jsdom has no
	// server: a failed request can reject after its test ends and fail the run.
	// Leave requests pending so the records each test seeds are the only data.
	apiFetch.setFetchHandler( () => new Promise( () => {} ) );
	registerBlockType( TEST_BLOCK, {
		apiVersion: 3,
		title: 'Test',
		category: 'text',
		attributes: {
			content: { type: 'string', default: '' },
			level: { type: 'number', default: 2 },
			metadata: { type: 'object' },
		},
		save() {
			return null;
		},
	} );
} );

beforeEach( () => {
	createSuggestion.mockReset();
	updateSuggestion.mockReset();
	deleteSuggestion.mockReset();
	vi.useFakeTimers();
} );

afterEach( () => {
	vi.useRealTimers();
} );

function createTestRegistry(
	intent: string,
	blocks: any[],
	currentUserId: number | null = ME
) {
	const registry = createRegistry();
	registry.register( noticesStore );
	registry.register( coreStore );
	// `setEditorIntent` compares the editor mode across the change so it can
	// announce a canvas swap, and `getEditorMode` reads the preferences store.
	registry.register( preferencesStore );
	registry.register( blockEditorStore );
	registry.register( editorStore );
	registry.dispatch( blockEditorStore ).resetBlocks( blocks );
	registry.dispatch( editorStore ).setEditedPost( 'post', POST_ID as any );
	if ( currentUserId !== null ) {
		( registry.dispatch( coreStore ) as any ).receiveCurrentUser( {
			id: currentUserId,
		} );
	}
	unlock( registry.dispatch( editorStore ) ).setEditorIntent( intent );
	return registry;
}

function renderWith(
	intent: string,
	blocks: any[],
	currentUserId: number | null = ME
) {
	const registry = createTestRegistry( intent, blocks, currentUserId );
	const wrapper = ( { children }: { children?: React.ReactNode } ) => (
		<RegistryProvider value={ registry }>
			<SuggestionSessionProvider>{ children }</SuggestionSessionProvider>
		</RegistryProvider>
	);
	return {
		registry,
		...render(
			<>
				<CaptureSession />
				<SuggestionAutoSave />
			</>,
			{ wrapper }
		),
	};
}

const heading = ( content = 'Hi', extra: Record< string, any > = {} ) =>
	createBlock( TEST_BLOCK, { content, level: 2, ...extra } );

// Seed a comment record so `getEntityRecord( 'root', 'comment', id )` resolves
// without an HTTP fetch, mirroring what `useNoteThreads`'s entity query would
// have populated by the time a suggestion is in flight.
function seedComment( registry: any, comment: any ) {
	registry
		.dispatch( coreStore )
		.receiveEntityRecords( 'root', 'comment', [ comment ] );
}

const markerOf = ( registry: any, clientId: string ) =>
	attributesOf( registry, clientId )?.metadata?.suggestion;

// Write a proposal the way the HOC does: the whole marker, keeping what is
// already on it (commentId, authorId).
function propose(
	registry: any,
	clientId: string,
	after: Record< string, any >,
	marker: Record< string, any > = {}
) {
	act( () => {
		const attributes = attributesOf( registry, clientId );
		registry.dispatch( blockEditorStore ).updateBlockAttributes( clientId, {
			metadata: {
				...attributes.metadata,
				suggestion: {
					type: 'pending-attributes',
					authorId: ME,
					...attributes.metadata?.suggestion,
					...marker,
					after,
				},
			},
		} );
	} );
}

// Stands in for the editor around the auto-saver, inside the session.
function CaptureSession() {
	useSuggestionSession();
	return null;
}

async function flushPromises() {
	await act( async () => {
		// Resolve any pending microtasks queued by setTimeout's await chain.
		await Promise.resolve();
	} );
}

async function pastDebounce() {
	await act( async () => {
		vi.advanceTimersByTime( 1500 );
	} );
	await flushPromises();
	await flushPromises();
}

// Suggesting is only offered with the Suggestion mode experiment on.
window.__experimentalSuggestionMode = true;

describe( 'SuggestionAutoSave', () => {
	it( 'POSTs a new suggestion after the debounce window and writes the note id onto the marker', async () => {
		createSuggestion.mockResolvedValue( { id: 42 } );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 3 } );

		// Before the debounce window: no POST.
		expect( createSuggestion ).not.toHaveBeenCalled();

		await pastDebounce();

		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( createSuggestion ).toHaveBeenCalledWith( {
			clientId: block.clientId,
			blockName: TEST_BLOCK,
			operations: [
				{
					type: 'attribute-set',
					attribute: 'level',
					before: 2,
					after: 3,
				},
			],
		} );
		expect( markerOf( registry, block.clientId ) ).toEqual( {
			type: 'pending-attributes',
			authorId: ME,
			after: { level: 3 },
			commentId: 42,
		} );
		// The live block is untouched.
		expect( attributesOf( registry, block.clientId ).level ).toBe( 2 );
	} );

	it( 'updates the same comment on subsequent edits', async () => {
		createSuggestion.mockResolvedValue( { id: 42 } );
		updateSuggestion.mockResolvedValue( { id: 42 } );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 3 } );
		await pastDebounce();
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );

		// User keeps editing.
		propose( registry, block.clientId, { level: 4 } );
		await pastDebounce();

		expect( updateSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( updateSuggestion ).toHaveBeenCalledWith(
			expect.objectContaining( {
				commentId: 42,
				operations: [
					expect.objectContaining( { attribute: 'level', after: 4 } ),
				],
			} )
		);
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'trashes the note when the marker has nothing left to propose', async () => {
		createSuggestion.mockResolvedValue( { id: 42 } );
		deleteSuggestion.mockResolvedValue( undefined );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 3 } );
		await pastDebounce();

		// The HOC never writes such a marker, but a peer or a stale sync
		// could: a proposal equal to the live value is no suggestion.
		propose( registry, block.clientId, { level: 2 } );
		await pastDebounce();

		expect( deleteSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( deleteSuggestion ).toHaveBeenCalledWith( {
			commentId: 42,
			clientId: block.clientId,
		} );
		expect(
			markerOf( registry, block.clientId ).commentId
		).toBeUndefined();
	} );

	it( 'does not duplicate work when the user keeps typing during an in-flight save', async () => {
		// `createSuggestion` resolves only when we explicitly let it.
		let resolveCreate!: ( value?: unknown ) => void;
		createSuggestion.mockImplementation(
			() =>
				new Promise( ( resolve ) => {
					resolveCreate = resolve;
				} )
		);
		updateSuggestion.mockResolvedValue( { id: 42 } );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 3 } );
		await act( async () => {
			vi.advanceTimersByTime( 1500 );
		} );
		await flushPromises();

		// Save_A is in flight. User keeps editing.
		propose( registry, block.clientId, { level: 4 } );
		await act( async () => {
			vi.advanceTimersByTime( 1500 );
		} );
		await flushPromises();

		// No duplicate create: the second sync is queued behind the
		// in-flight create.
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( updateSuggestion ).toHaveBeenCalledTimes( 0 );

		// Let save_A complete; the queued sync_B should now run as an update
		// on the just-issued comment id.
		await act( async () => {
			resolveCreate( { id: 42 } );
		} );
		await flushPromises();
		await flushPromises();
		await flushPromises();

		expect( updateSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( updateSuggestion ).toHaveBeenCalledWith(
			expect.objectContaining( {
				commentId: 42,
				operations: [ expect.objectContaining( { after: 4 } ) ],
			} )
		);
	} );

	it( 'creates a fresh suggestion when the linked note has been resolved', async () => {
		createSuggestion
			.mockResolvedValueOnce( { id: 42 } )
			.mockResolvedValueOnce( { id: 43 } );
		updateSuggestion.mockResolvedValue( { id: 42 } );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );

		// User A's first edit. Auto-save creates note 42.
		propose( registry, block.clientId, { level: 3 } );
		await pastDebounce();
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );

		// User B accepts note 42: the server flips status to 'approved'.
		seedComment( registry, { id: 42, status: 'approved' } );

		// User A keeps editing the same block.
		propose( registry, block.clientId, { level: 4 } );
		await pastDebounce();

		// The new edit must NOT update the resolved note 42; it spawns a
		// fresh note that coexists with the resolved one.
		expect( updateSuggestion ).not.toHaveBeenCalled();
		expect( createSuggestion ).toHaveBeenCalledTimes( 2 );
		expect( createSuggestion ).toHaveBeenLastCalledWith(
			expect.objectContaining( {
				clientId: block.clientId,
				operations: [
					expect.objectContaining( { attribute: 'level', after: 4 } ),
				],
			} )
		);
		expect( markerOf( registry, block.clientId ).commentId ).toBe( 43 );
	} );

	it( 'opens a fresh note when a removal replaces a pending move', async () => {
		/*
		 * Deleting a block with a pending move swaps the move's marker for a
		 * removal. The move's note is a separate suggestion: rewriting it as
		 * the removal left nothing for undo to bring back, since the marker
		 * undo restores still names a note that now proposes a removal.
		 */
		createSuggestion
			.mockResolvedValueOnce( { id: 42 } )
			.mockResolvedValueOnce( { id: 43 } );
		updateSuggestion.mockResolvedValue( { id: 42 } );
		const first = heading( 'First' );
		const second = heading( 'Second' );
		const { registry } = renderWith( 'suggest', [ second, first ] );
		const setMarker = ( suggestion: Record< string, any > ) =>
			act( () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( first.clientId, {
						metadata: { suggestion },
					} );
			} );

		setMarker( {
			type: 'pending-move',
			authorId: ME,
			fromIndex: 0,
			fromParentClientId: null,
			fromAnchorClientId: null,
			crossedParents: false,
		} );
		await pastDebounce();
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		const moveOperations = createSuggestion.mock.calls[ 0 ][ 0 ].operations;
		expect( moveOperations[ 0 ].type ).toBe( 'block-move' );
		seedComment( registry, {
			id: 42,
			status: 'hold',
			type: 'note',
			post: POST_ID,
			meta: {
				_wp_suggestion: JSON.stringify( {
					schemaVersion: 2,
					blockName: TEST_BLOCK,
					operations: moveOperations,
				} ),
			},
		} );

		setMarker( { type: 'pending-remove', authorId: ME } );
		await pastDebounce();

		expect( updateSuggestion ).not.toHaveBeenCalled();
		expect( createSuggestion ).toHaveBeenCalledTimes( 2 );
		expect(
			createSuggestion.mock.calls[ 1 ][ 0 ].operations[ 0 ].type
		).toBe( 'block-remove' );
		expect( markerOf( registry, first.clientId ).commentId ).toBe( 43 );
	} );

	it.each( [ 'applied-unsaved', 'rejected-unsaved' ] )(
		'creates a fresh suggestion when the linked note was decided but not saved (%s)',
		async ( lifecycle ) => {
			createSuggestion
				.mockResolvedValueOnce( { id: 42 } )
				.mockResolvedValueOnce( { id: 43 } );
			updateSuggestion.mockResolvedValue( { id: 42 } );
			const block = heading();
			const { registry } = renderWith( 'suggest', [ block ] );

			propose( registry, block.clientId, { level: 3 } );
			await pastDebounce();

			// A reviewer decided note 42; it stays open until the post saves.
			seedComment( registry, {
				id: 42,
				status: 'hold',
				meta: { _wp_suggestion_status: lifecycle },
			} );

			propose( registry, block.clientId, { level: 4 } );
			await pastDebounce();

			// The reviewer's evidence is never rewritten.
			expect( updateSuggestion ).not.toHaveBeenCalled();
			expect( createSuggestion ).toHaveBeenCalledTimes( 2 );
		}
	);

	it( 'continues to update the linked note while it is still pending', async () => {
		createSuggestion.mockResolvedValue( { id: 42 } );
		updateSuggestion.mockResolvedValue( { id: 42 } );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 3 } );
		await pastDebounce();

		seedComment( registry, { id: 42, status: 'hold' } );

		propose( registry, block.clientId, { level: 4 } );
		await pastDebounce();

		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( updateSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( updateSuggestion ).toHaveBeenCalledWith(
			expect.objectContaining( { commentId: 42 } )
		);
	} );

	it( 'does not create a second note when the marker has no commentId but metadata.noteId links a pending attribute note', async () => {
		updateSuggestion.mockResolvedValue( { id: 42 } );
		// The editor was closed between the create and the commentId
		// write-back; the link survives in `metadata.noteId`.
		const block = heading( 'Hi', {
			metadata: {
				noteId: [ 42 ],
				suggestion: {
					type: 'pending-attributes',
					authorId: ME,
					after: { level: 3 },
				},
			},
		} );
		const { registry } = renderWith( 'suggest', [ block ] );
		seedComment( registry, {
			id: 42,
			status: 'hold',
			type: 'note',
			post: POST_ID,
			author: ME,
			meta: {
				_wp_suggestion_status: 'pending',
				_wp_suggestion: JSON.stringify( {
					schemaVersion: 2,
					blockName: TEST_BLOCK,
					baseRevision: null,
					operations: [
						{
							type: 'attribute-set',
							attribute: 'level',
							before: 2,
							after: 3,
						},
					],
				} ),
			},
		} );

		propose( registry, block.clientId, { level: 4 } );
		await pastDebounce();

		expect( createSuggestion ).not.toHaveBeenCalled();
		expect( updateSuggestion ).toHaveBeenCalledWith(
			expect.objectContaining( {
				commentId: 42,
				operations: [
					expect.objectContaining( { attribute: 'level', after: 4 } ),
				],
			} )
		);
	} );

	it( 'ignores a marker commentId that names a note on another post', async () => {
		createSuggestion.mockResolvedValue( { id: 43 } );
		// Content is editable by anyone who can edit the post, so an id read
		// from it is only a hint: this one points at someone else's note.
		const block = heading( 'Hi', {
			metadata: {
				suggestion: {
					type: 'pending-attributes',
					after: { level: 3 },
					commentId: 99,
				},
			},
		} );
		const { registry } = renderWith( 'suggest', [ block ] );
		seedComment( registry, {
			id: 99,
			status: 'hold',
			type: 'note',
			post: 123,
		} );

		propose( registry, block.clientId, { level: 4 } );
		await pastDebounce();

		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( updateSuggestion ).not.toHaveBeenCalled();
		expect( deleteSuggestion ).not.toHaveBeenCalled();
		expect( markerOf( registry, block.clientId ).commentId ).toBe( 43 );
	} );

	it( 'waits for a hinted note core-data has not resolved instead of opening a second one', async () => {
		createSuggestion.mockResolvedValue( { id: 43 } );
		const block = heading( 'Hi', {
			metadata: {
				suggestion: {
					type: 'pending-attributes',
					after: { level: 3 },
					commentId: 99,
				},
			},
		} );
		const { registry } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 4 } );
		await pastDebounce();

		expect( updateSuggestion ).not.toHaveBeenCalled();
		expect( deleteSuggestion ).not.toHaveBeenCalled();
		expect( createSuggestion ).not.toHaveBeenCalled();
	} );

	describe( 'a hinted note that has to be fetched', () => {
		const hinted = () =>
			heading( 'Hi', {
				metadata: {
					suggestion: {
						type: 'pending-attributes',
						authorId: ME,
						after: { level: 3 },
						commentId: 99,
					},
				},
			} );
		const answerNote = ( answer: () => Promise< unknown > ) =>
			apiFetch.setFetchHandler( ( options ) =>
				options.path?.startsWith( '/wp/v2/comments/99' )
					? answer()
					: new Promise( () => {} )
			);
		// A resolver starts on a timer, and the lookup settles over a few
		// turns of the promise queue.
		async function settle() {
			for ( let i = 0; i < 10; i++ ) {
				await act( async () => {
					vi.advanceTimersByTime( 1 );
				} );
				await flushPromises();
			}
		}

		afterEach( () => {
			apiFetch.setFetchHandler( () => new Promise( () => {} ) );
		} );

		it( 'saves to the note once it has loaded', async () => {
			updateSuggestion.mockResolvedValue( { id: 99 } );
			let load!: ( note: unknown ) => void;
			answerNote(
				() =>
					new Promise( ( resolve ) => {
						load = resolve;
					} )
			);
			const block = hinted();
			const { registry } = renderWith( 'suggest', [ block ] );

			propose( registry, block.clientId, { level: 4 } );
			await pastDebounce();
			await settle();
			expect( updateSuggestion ).not.toHaveBeenCalled();

			// The note arrives with no further edit to the block.
			await act( async () => {
				// Core-data reads a single record off the raw response.
				load( {
					headers: new Headers(),
					json: async () => ( {
						id: 99,
						post: POST_ID,
						author: ME,
						type: 'note',
						status: 'hold',
						meta: { _wp_suggestion_status: 'pending' },
					} ),
				} );
			} );
			await settle();

			expect( updateSuggestion ).toHaveBeenCalledTimes( 1 );
			expect( updateSuggestion ).toHaveBeenCalledWith(
				expect.objectContaining( { commentId: 99 } )
			);
			expect( createSuggestion ).not.toHaveBeenCalled();
		} );

		it( 'opens a fresh note when the hinted one is gone', async () => {
			createSuggestion.mockResolvedValue( { id: 43 } );
			// The raw response, which is what such a request rejects with.
			answerNote( () => Promise.reject( { status: 404 } ) );
			const block = hinted();
			const { registry } = renderWith( 'suggest', [ block ] );

			propose( registry, block.clientId, { level: 4 } );
			await pastDebounce();
			await settle();

			expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
			expect( updateSuggestion ).not.toHaveBeenCalled();
			expect( markerOf( registry, block.clientId ).commentId ).toBe( 43 );
		} );

		it( 'tries again when the lookup fails for a passing reason', async () => {
			createSuggestion.mockResolvedValue( { id: 43 } );
			let lookups = 0;
			answerNote( () => {
				lookups++;
				return Promise.reject( {
					code: 'fetch_error',
					message: 'Offline.',
				} );
			} );
			const block = hinted();
			const { registry } = renderWith( 'suggest', [ block ] );

			propose( registry, block.clientId, { level: 4 } );
			await pastDebounce();
			await settle();
			expect( lookups ).toBe( 1 );

			await act( async () => {
				vi.advanceTimersByTime( 5000 );
			} );
			await settle();

			// The note may well be there: it is asked for again, and no
			// second one is opened.
			expect( lookups ).toBe( 2 );
			expect( createSuggestion ).not.toHaveBeenCalled();
			expect( updateSuggestion ).not.toHaveBeenCalled();
		} );
	} );

	it( 'never saves a marker with no recorded author as the current user’s', async () => {
		// Anyone who can edit the post can plant a marker in its content.
		const block = heading( 'Hi', {
			metadata: {
				suggestion: {
					type: 'pending-attributes',
					after: { level: 3 },
				},
			},
		} );
		const { registry } = renderWith( 'suggest', [ block ] );

		await pastDebounce();

		expect( createSuggestion ).not.toHaveBeenCalled();
		expect( updateSuggestion ).not.toHaveBeenCalled();
		expect( deleteSuggestion ).not.toHaveBeenCalled();
		expect( markerOf( registry, block.clientId ) ).toEqual( {
			type: 'pending-attributes',
			after: { level: 3 },
		} );
	} );

	it( 'saves nothing until the current user is known', async () => {
		createSuggestion.mockResolvedValue( { id: 42 } );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ], null );

		// Neither a marker with no author nor one naming the user is
		// saved while nobody can be told to be its author.
		propose( registry, block.clientId, { level: 3 }, { authorId: null } );
		await pastDebounce();
		propose( registry, block.clientId, { level: 4 }, { authorId: ME } );
		await pastDebounce();
		expect( createSuggestion ).not.toHaveBeenCalled();

		act( () => {
			registry
				.dispatch( coreStore )
				.receiveCurrentUser( { id: ME } as any );
		} );
		await pastDebounce();

		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( markerOf( registry, block.clientId ).commentId ).toBe( 42 );
	} );

	it( 'ignores a hinted note that belongs to another user', async () => {
		createSuggestion.mockResolvedValue( { id: 43 } );
		const block = heading( 'Hi', {
			metadata: {
				suggestion: {
					type: 'pending-attributes',
					authorId: 3,
					after: { level: 3 },
					commentId: 99,
				},
			},
		} );
		const { registry } = renderWith( 'suggest', [ block ] );
		act( () => {
			registry
				.dispatch( coreStore )
				.receiveCurrentUser( { id: 3 } as any );
		} );
		seedComment( registry, {
			id: 99,
			status: 'hold',
			type: 'note',
			post: POST_ID,
			author: 8,
		} );

		propose( registry, block.clientId, { level: 4 } );
		await pastDebounce();

		expect( updateSuggestion ).not.toHaveBeenCalled();
		expect( deleteSuggestion ).not.toHaveBeenCalled();
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not re-save a reloaded marker whose note already holds the same operations', async () => {
		const block = heading( 'Hi', {
			metadata: {
				noteId: [ 42 ],
				suggestion: {
					type: 'pending-attributes',
					authorId: ME,
					after: { level: 3 },
					commentId: 42,
				},
			},
		} );
		const { registry } = renderWith( 'suggest', [ block ] );
		seedComment( registry, {
			id: 42,
			status: 'hold',
			type: 'note',
			post: POST_ID,
			author: ME,
			meta: {
				_wp_suggestion_status: 'pending',
				_wp_suggestion: JSON.stringify( {
					schemaVersion: 2,
					blockName: TEST_BLOCK,
					baseRevision: null,
					operations: [
						{
							type: 'attribute-set',
							attribute: 'level',
							before: 2,
							after: 3,
						},
					],
				} ),
			},
		} );
		await pastDebounce();

		expect( updateSuggestion ).not.toHaveBeenCalled();
		expect( createSuggestion ).not.toHaveBeenCalled();
	} );

	it( 'opens a fresh note when the same proposal returns after its marker left', async () => {
		createSuggestion
			.mockResolvedValueOnce( { id: 42 } )
			.mockResolvedValueOnce( { id: 43 } );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 3 } );
		await pastDebounce();
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );

		// Undo pops the marker; the collector trashes note 42.
		act( () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( block.clientId, { metadata: {} } );
		} );
		seedComment( registry, { id: 42, status: 'trash' } );
		await pastDebounce();

		// The same proposal again is a new suggestion, not a no-op.
		propose( registry, block.clientId, { level: 3 } );
		await pastDebounce();
		expect( createSuggestion ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'opens a fresh note when the same proposal returns after its marker left while editing', async () => {
		createSuggestion
			.mockResolvedValueOnce( { id: 42 } )
			.mockResolvedValueOnce( { id: 43 } );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );
		const setIntent = ( intent: string ) =>
			act( () => {
				unlock( registry.dispatch( editorStore ) ).setEditorIntent(
					intent
				);
			} );

		propose( registry, block.clientId, { level: 3 } );
		await pastDebounce();
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );

		// The marker leaves while Editing: a reviewer rejected it there.
		setIntent( 'edit' );
		act( () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( block.clientId, { metadata: {} } );
		} );
		seedComment( registry, { id: 42, status: 'approved' } );
		setIntent( 'suggest' );

		// The same proposal again is a new suggestion, not a no-op.
		propose( registry, block.clientId, { level: 3 } );
		await pastDebounce();
		expect( createSuggestion ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'trashes the note it opened when the suggestion was undone during the save', async () => {
		let resolveCreate!: ( value?: unknown ) => void;
		createSuggestion.mockImplementation(
			() =>
				new Promise( ( resolve ) => {
					resolveCreate = resolve;
				} )
		);
		deleteSuggestion.mockResolvedValue( undefined );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 3 } );
		await act( async () => {
			vi.advanceTimersByTime( 1500 );
		} );
		await flushPromises();
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );

		// Undo pops the marker while the request is in flight.
		act( () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( block.clientId, { metadata: {} } );
		} );
		await act( async () => {
			resolveCreate( { id: 42 } );
		} );
		await flushPromises();
		await flushPromises();

		// No marker points at the note, so nothing else would withdraw it.
		expect( deleteSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( deleteSuggestion ).toHaveBeenCalledWith( {
			commentId: 42,
			clientId: block.clientId,
		} );
		expect( markerOf( registry, block.clientId ) ).toBeUndefined();
	} );

	it( 'leaves a proposal another author wrote to that author', async () => {
		const block = heading( 'Hi', {
			metadata: {
				suggestion: {
					type: 'pending-attributes',
					authorId: 7,
					after: { level: 3 },
				},
			},
		} );
		const { registry } = renderWith( 'suggest', [ block ] );
		act( () => {
			registry
				.dispatch( coreStore )
				.receiveCurrentUser( { id: 3 } as any );
		} );

		propose( registry, block.clientId, { level: 4 }, { authorId: 7 } );
		await pastDebounce();

		expect( createSuggestion ).not.toHaveBeenCalled();
	} );

	it( 'saves the current user’s proposal nested on another author’s block', async () => {
		createSuggestion.mockResolvedValue( { id: 15 } );
		const block = heading( 'Hi', {
			metadata: {
				suggestion: {
					type: 'pending-attributes',
					authorId: 7,
					commentId: 12,
					after: { level: 3 },
					nested: [
						{
							type: 'pending-attributes',
							authorId: 3,
							after: { content: 'Hello' },
						},
					],
				},
			},
		} );
		const { registry } = renderWith( 'suggest', [ block ] );
		act( () => {
			registry
				.dispatch( coreStore )
				.receiveCurrentUser( { id: 3 } as any );
		} );
		await pastDebounce();

		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( createSuggestion ).toHaveBeenCalledWith( {
			clientId: block.clientId,
			blockName: TEST_BLOCK,
			operations: [
				{
					type: 'attribute-set',
					attribute: 'content',
					before: 'Hi',
					after: 'Hello',
				},
			],
		} );
		expect( markerOf( registry, block.clientId ) ).toEqual( {
			type: 'pending-attributes',
			authorId: 7,
			commentId: 12,
			after: { level: 3 },
			nested: [
				{
					type: 'pending-attributes',
					authorId: 3,
					after: { content: 'Hello' },
					commentId: 15,
				},
			],
		} );
	} );

	it( 'does nothing when the editor is not in Suggest intent', async () => {
		const block = heading();
		const { registry } = renderWith( 'edit', [ block ] );

		propose( registry, block.clientId, { level: 3 } );
		await act( async () => {
			vi.advanceTimersByTime( 5000 );
		} );
		await flushPromises();

		expect( createSuggestion ).not.toHaveBeenCalled();
	} );

	it( 'saves a pending suggestion right away when the user leaves Suggest intent', async () => {
		createSuggestion.mockResolvedValue( { id: 42 } );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 3 } );

		// Leave Suggest mode mid-debounce. The suggestion was already made,
		// so it must not wait for a return to Suggest intent to persist.
		await act( async () => {
			vi.advanceTimersByTime( 500 );
		} );
		act( () => {
			unlock( registry.dispatch( editorStore ) ).setEditorIntent(
				'edit'
			);
		} );
		await flushPromises();
		await flushPromises();

		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );

		// Returning to Suggest does not save the same proposal twice.
		act( () => {
			unlock( registry.dispatch( editorStore ) ).setEditorIntent(
				'suggest'
			);
		} );
		await act( async () => {
			vi.advanceTimersByTime( 5000 );
		} );
		await flushPromises();

		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
	} );

	it( "does not postpone one block's save while another keeps changing", async () => {
		createSuggestion.mockImplementation( async ( { clientId } ) => ( {
			id: clientId === 'a' ? 1 : 2,
		} ) );
		const a = heading( 'A' );
		const b = heading( 'B' );
		const { registry } = renderWith( 'suggest', [ a, b ] );

		propose( registry, a.clientId, { level: 3 } );

		// Keep editing B every 500ms, past A's debounce window.
		for ( let i = 0; i < 4; i++ ) {
			propose( registry, b.clientId, { level: 3 + i } );
			await act( async () => {
				vi.advanceTimersByTime( 500 );
			} );
		}
		await flushPromises();
		await flushPromises();

		expect( createSuggestion ).toHaveBeenCalledWith(
			expect.objectContaining( { clientId: a.clientId } )
		);
		expect( createSuggestion ).not.toHaveBeenCalledWith(
			expect.objectContaining( { clientId: b.clientId } )
		);
	} );

	it( 'saves a pending suggestion when it unmounts', async () => {
		createSuggestion.mockResolvedValue( { id: 42 } );
		const block = heading();
		const { registry, rerender } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 3 } );

		rerender( <CaptureSession /> );
		await flushPromises();
		await flushPromises();

		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'saves a pending suggestion when the page is hidden', async () => {
		createSuggestion.mockResolvedValue( { id: 42 } );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 3 } );
		const visibility = vi
			.spyOn( document, 'visibilityState', 'get' )
			.mockReturnValue( 'hidden' );
		act( () => {
			document.dispatchEvent( new Event( 'visibilitychange' ) );
		} );
		visibility.mockRestore();
		await flushPromises();

		// No debounce elapsed: closing the tab would have dropped it.
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'retries a save that failed without waiting for another edit', async () => {
		createSuggestion
			.mockRejectedValueOnce( new Error( 'Network error' ) )
			.mockResolvedValue( { id: 42 } );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 3 } );
		await pastDebounce();
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		expect(
			markerOf( registry, block.clientId ).commentId
		).toBeUndefined();

		await act( async () => {
			vi.advanceTimersByTime( 5000 );
		} );
		await flushPromises();
		await flushPromises();

		expect( createSuggestion ).toHaveBeenCalledTimes( 2 );
		expect( markerOf( registry, block.clientId ).commentId ).toBe( 42 );
	} );

	it( 'gives up on a save that keeps failing', async () => {
		createSuggestion.mockRejectedValue( new Error( 'Too large' ) );
		const block = heading();
		const { registry } = renderWith( 'suggest', [ block ] );

		propose( registry, block.clientId, { level: 3 } );
		await pastDebounce();
		for ( let round = 0; round < 6; round++ ) {
			await act( async () => {
				vi.advanceTimersByTime( 5000 );
			} );
			await flushPromises();
			await flushPromises();
		}

		expect( createSuggestion ).toHaveBeenCalledTimes( 3 );
	} );

	it( 'saves the post title proposal with no block to link', async () => {
		createSuggestion.mockResolvedValue( { id: 9 } );
		const { registry } = renderWith( 'suggest', [] );

		act( () => {
			unlock( registry.dispatch( editorStore ) ).setPostFieldProposal(
				'title',
				{ attribute: 'title', baseline: 'Old', proposed: 'New' }
			);
		} );
		await pastDebounce();

		expect( createSuggestion ).toHaveBeenCalledWith( {
			clientId: undefined,
			blockName: '',
			operations: [
				{
					type: 'post-attribute-set',
					attribute: 'title',
					before: 'Old',
					after: 'New',
				},
			],
		} );
		expect( POST_TITLE_CLIENT_ID ).toBe( '__post_title__' );
	} );

	it( 'saves each post field proposal as its own note', async () => {
		createSuggestion.mockResolvedValue( { id: 10 } );
		const { registry } = renderWith( 'suggest', [] );

		act( () => {
			const { setPostFieldProposal } = unlock(
				registry.dispatch( editorStore )
			);
			setPostFieldProposal( 'excerpt', {
				attribute: 'excerpt',
				baseline: 'Old',
				proposed: 'New',
			} );
			setPostFieldProposal( 'meta.my_meta', {
				attribute: 'meta',
				key: 'my_meta',
				baseline: '',
				proposed: 'x',
			} );
		} );
		await pastDebounce();

		expect( createSuggestion ).toHaveBeenCalledTimes( 2 );
		expect( createSuggestion ).toHaveBeenCalledWith( {
			clientId: undefined,
			blockName: '',
			operations: [
				{
					type: 'post-attribute-set',
					attribute: 'meta',
					key: 'my_meta',
					before: '',
					after: 'x',
				},
			],
		} );
	} );
} );

describe( 'operationsForBlock', () => {
	const treeStub = {
		getBlock: ( clientId: string ) => ( {
			clientId,
			name: 'core/paragraph',
			attributes: {},
			innerBlocks: [],
		} ),
		getBlockName: () => 'core/paragraph',
		getBlockRootClientId: () => '',
		getBlockOrder: () => [ 'a' ],
		getBlockAttributes: () => ( {} ),
	} as any;

	it( 'derives attribute-set ops from live attributes and the marker after', () => {
		expect(
			operationsForBlock(
				'a',
				{
					level: 2,
					metadata: {
						suggestion: {
							type: 'pending-attributes',
							after: { level: 3 },
						},
					},
				},
				{ type: 'pending-attributes', after: { level: 3 } },
				undefined,
				treeStub
			)
		).toEqual( [
			{ type: 'attribute-set', attribute: 'level', before: 2, after: 3 },
		] );
	} );

	it( 'names the group a grouped proposal belongs to', () => {
		const marker = {
			type: 'pending-attributes' as const,
			after: { level: 3 },
			groupId: 'sg-1',
		};
		expect(
			operationsForBlock(
				'a',
				{ level: 2, metadata: { suggestion: marker } },
				marker,
				undefined,
				treeStub
			)
		).toEqual( [
			{
				type: 'attribute-set',
				attribute: 'level',
				before: 2,
				after: 3,
				groupId: 'sg-1',
			},
		] );
	} );

	it( 'emits the recorded structural op first, then attribute ops', () => {
		const op = { type: 'block-move', clientId: 'a', fromIndex: 1 };
		expect(
			operationsForBlock(
				'a',
				{ level: 2 },
				{ type: 'pending-move', fromIndex: 1, after: { level: 3 } },
				{ op, seq: 1, blockName: 'core/paragraph' },
				treeStub
			)
		).toEqual( [
			op,
			{ type: 'attribute-set', attribute: 'level', before: 2, after: 3 },
		] );
	} );

	it( 'derives the structural op from the marker when no capture was recorded', () => {
		expect(
			operationsForBlock(
				'a',
				{ level: 2 },
				{ type: 'pending-remove' },
				undefined,
				treeStub
			)
		).toEqual( [
			expect.objectContaining( { type: 'block-remove', clientId: 'a' } ),
		] );
	} );

	it( 'derives post-attribute-set ops for the title proposal', () => {
		expect(
			postOperationsFromTitle( { baseline: 'Old', proposed: 'New' } )
		).toEqual( [
			{
				type: 'post-attribute-set',
				attribute: 'title',
				before: 'Old',
				after: 'New',
			},
		] );
		expect(
			postOperationsFromTitle( { baseline: 'Same', proposed: 'Same' } )
		).toEqual( [] );
	} );
} );
