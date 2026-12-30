import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { render, act } from '@testing-library/react';
import apiFetch from '@wordpress/api-fetch';
import { useEffect } from '@wordpress/element';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as preferencesStore } from '@wordpress/preferences';
import { createBlock, registerBlockType } from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import SuggestionContentReconciler, {
	contentKey,
} from '../suggestion-content-reconciler';
import {
	SuggestionSessionProvider,
	useSuggestionSession,
} from '../suggestion-session';
import {
	registerSuggestionFormat,
	unregisterSuggestionFormats,
} from '../../inline-suggestions';
import { store as editorStore } from '../../../store';
import { unlock } from '../../../lock-unlock';

// The editor store pulls in `@wordpress/viewport`, which reads
// `window.matchMedia` while loading.
vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

// The mock factory is hoisted above the imports, so the functions it hands
// out have to be created there too.
const { createSuggestion, deleteSuggestion } = vi.hoisted( () => ( {
	createSuggestion: vi.fn(),
	deleteSuggestion: vi.fn(),
} ) );

vi.mock( import( '../provider' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		useSuggestionsProvider: () =>
			( {
				createSuggestion,
				deleteSuggestion,
			} ) as unknown as ReturnType<
				typeof actual.useSuggestionsProvider
			>,
	};
} );

const TEST_BLOCK_NAME = 'core/test-content-reconciler';

beforeAll( () => {
	// The real core-data store resolves selectors over REST, and jsdom has no
	// server: a failed request can reject after its test ends and fail the run.
	// Leave requests pending so the records each test seeds are the only data.
	apiFetch.setFetchHandler( () => new Promise( () => {} ) );
	registerSuggestionFormat();
	registerBlockType( TEST_BLOCK_NAME, {
		apiVersion: 3,
		title: 'Test block',
		category: 'text',
		attributes: {
			content: { type: 'string' },
			metadata: { type: 'object' },
		},
		save: () => null,
	} );
} );

afterAll( () => {
	unregisterSuggestionFormats();
} );

beforeEach( () => {
	createSuggestion.mockReset();
	deleteSuggestion.mockReset();
	deleteSuggestion.mockResolvedValue( undefined );
} );

// Test harness exposes the overlay API via a render-prop ref so tests can
// call `requestContentSuggestion` the way the per-block HOC does.
const overlayRef: { current: any } = { current: null };
function CaptureOverlay() {
	const overlay = useSuggestionSession();
	useEffect( () => {
		overlayRef.current = overlay;
	}, [ overlay ] );
	return null;
}

function setup( { content = 'Hello' } = {} ) {
	const registry = createRegistry();
	registry.register( noticesStore );
	registry.register( coreStore );
	registry.register( preferencesStore );
	registry.register( blockEditorStore );
	registry.register( editorStore );
	unlock( registry.dispatch( editorStore ) ).setEditorIntent( 'suggest' );

	const block = createBlock( TEST_BLOCK_NAME, {} );
	registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );
	registry
		.dispatch( blockEditorStore )
		.updateBlockAttributes( block.clientId, {
			content: RichTextData.fromHTMLString( content ),
		} );

	const wrapper = ( { children }: { children?: React.ReactNode } ) => (
		<RegistryProvider value={ registry }>
			<SuggestionSessionProvider>{ children }</SuggestionSessionProvider>
		</RegistryProvider>
	);

	render(
		<>
			<CaptureOverlay />
			<SuggestionContentReconciler />
		</>,
		{ wrapper }
	);

	const getContent = () =>
		String(
			registry
				.select( blockEditorStore )
				.getBlockAttributes( block.clientId )?.content ?? ''
		);
	const getNotices = () =>
		registry
			.select( noticesStore )
			.getNotices()
			.filter( ( { status } ) => status === 'warning' );

	return { registry, clientId: block.clientId, getContent, getNotices };
}

function deferred() {
	let resolve: any;
	let reject: any;
	const promise = new Promise( ( res, rej ) => {
		resolve = res;
		reject = rej;
	} );
	return { promise, resolve, reject };
}

async function flushPromises() {
	await act( async () => {
		for ( let i = 0; i < 10; i++ ) {
			await Promise.resolve();
		}
	} );
}

const insertPlan = ( at = 5, text = ' world' ) => ( {
	kind: 'edit',
	actions: [ { type: 'insert-add', text, at, newNote: true } ],
} );

// Suggesting is only offered with the Suggestion mode experiment on.
window.__experimentalSuggestionMode = true;

describe( 'SuggestionContentReconciler', () => {
	it( 'writes the planned markers when the content is unchanged (happy path)', async () => {
		const { clientId, getContent } = setup();
		createSuggestion.mockResolvedValue( { id: 5 } );

		let accepted;
		act( () => {
			accepted = overlayRef.current.requestContentSuggestion( {
				clientId,
				blockName: TEST_BLOCK_NAME,
				prevContent: RichTextData.fromHTMLString( 'Hello' ),
				plan: insertPlan(),
			} );
		} );
		expect( accepted ).toBe( true );
		await flushPromises();

		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( getContent() ).toContain( 'data-suggestion-id="5"' );
		expect( getContent() ).toContain( ' world' );
	} );

	it( 'writes the markers to the rich text attribute the request names', async () => {
		const { registry, clientId, getContent } = setup();
		const caption = RichTextData.fromHTMLString( 'Hello' );
		registry
			.dispatch( blockEditorStore )
			.updateBlockAttributes( clientId, { caption } );
		createSuggestion.mockResolvedValue( { id: 9 } );

		act( () => {
			overlayRef.current.requestContentSuggestion( {
				clientId,
				blockName: TEST_BLOCK_NAME,
				attributeKey: 'caption',
				prevContent: caption,
				plan: insertPlan(),
			} );
		} );
		await flushPromises();

		expect( createSuggestion.mock.calls[ 0 ][ 0 ].operations ).toEqual( [
			expect.objectContaining( { attribute: 'caption' } ),
		] );
		expect(
			String(
				registry
					.select( blockEditorStore )
					.getBlockAttributes( clientId )?.caption
			)
		).toMatch(
			/^Hello<mark [^>]*data-suggestion-id="9"[^>]*> world<\/mark>$/
		);
		expect( getContent() ).toBe( 'Hello' );
	} );

	it( 'opens one replace note for a replacement', async () => {
		const { clientId, getContent } = setup( { content: 'writers: a' } );
		createSuggestion.mockResolvedValue( { id: 5 } );

		act( () => {
			overlayRef.current.requestContentSuggestion( {
				clientId,
				blockName: TEST_BLOCK_NAME,
				prevContent: RichTextData.fromHTMLString( 'writers: a' ),
				plan: {
					kind: 'replace',
					actions: [
						{
							type: 'replace',
							start: 0,
							end: 7,
							text: 'かきて',
							newNote: true,
						},
					],
				},
			} );
		} );
		await flushPromises();

		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( createSuggestion.mock.calls[ 0 ][ 0 ].operations ).toEqual( [
			expect.objectContaining( { suggestionType: 'replace' } ),
		] );
		expect( getContent() ).toMatch(
			/^<mark [^>]*data-suggestion-id="5"[^>]*>かきて<\/mark><mark [^>]*data-suggestion-id="5"[^>]*>writers<\/mark>: a$/
		);
	} );

	it( 'does not take a request for a block another entity owns', async () => {
		const { registry, clientId } = setup();
		const inner = createBlock( TEST_BLOCK_NAME, { content: 'Hello' } );
		const dispatch: any = registry.dispatch( blockEditorStore );
		dispatch.setHasControlledInnerBlocks( clientId, true );
		dispatch.replaceInnerBlocks( clientId, [ inner ] );

		let accepted;
		act( () => {
			accepted = overlayRef.current.requestContentSuggestion( {
				clientId: inner.clientId,
				blockName: TEST_BLOCK_NAME,
				prevContent: RichTextData.fromHTMLString( 'Hello' ),
				plan: insertPlan(),
			} );
		} );
		await flushPromises();

		expect( accepted ).toBe( false );
		expect( createSuggestion ).not.toHaveBeenCalled();
	} );

	it( 'grows an existing marker without opening a note', async () => {
		const marked =
			'Hi <mark class="wp-suggestion-add" data-suggestion-id="9" data-suggestion-type="add">new</mark>';
		const { clientId, getContent } = setup( { content: marked } );

		let accepted;
		act( () => {
			accepted = overlayRef.current.requestContentSuggestion( {
				clientId,
				blockName: TEST_BLOCK_NAME,
				prevContent: RichTextData.fromHTMLString( marked ),
				plan: {
					kind: 'edit',
					// A revision of a proposal that already has a note.
					actions: [
						{ type: 'grow-add', text: 'er', id: '9', at: 6 },
					],
				},
			} );
		} );
		expect( accepted ).toBe( true );
		await flushPromises();

		expect( createSuggestion ).not.toHaveBeenCalled();
		expect( getContent() ).toContain( '>newer</mark>' );
	} );

	it( 'declines synchronously when the plan is not executable', () => {
		const { clientId } = setup();

		let accepted;
		act( () => {
			accepted = overlayRef.current.requestContentSuggestion( {
				clientId,
				blockName: TEST_BLOCK_NAME,
				prevContent: RichTextData.fromHTMLString( 'Hello' ),
				plan: {
					kind: 'edit',
					// `remove-add` retires a note: not this handler's job.
					actions: [ { type: 'remove-add', id: '9' } ],
				},
			} );
		} );

		expect( accepted ).toBe( false );
		expect( createSuggestion ).not.toHaveBeenCalled();
	} );

	it( 'queues a second edit on the same block instead of dropping it', async () => {
		const { clientId, getContent, getNotices } = setup();
		const firstNote = deferred();
		createSuggestion.mockReturnValueOnce( firstNote.promise );
		createSuggestion.mockResolvedValue( { id: 6 } );

		let firstAccepted;
		let secondAccepted;
		act( () => {
			firstAccepted = overlayRef.current.requestContentSuggestion( {
				clientId,
				blockName: TEST_BLOCK_NAME,
				prevContent: RichTextData.fromHTMLString( 'Hello' ),
				plan: insertPlan( 5, ' world' ),
			} );
			secondAccepted = overlayRef.current.requestContentSuggestion( {
				clientId,
				blockName: TEST_BLOCK_NAME,
				prevContent: RichTextData.fromHTMLString( 'Hello' ),
				plan: insertPlan( 0, 'Oh, ' ),
			} );
		} );
		await flushPromises();

		// Both were accepted; the second waits for the first instead of
		// vanishing on an in-flight guard.
		expect( firstAccepted ).toBe( true );
		expect( secondAccepted ).toBe( true );
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );

		await act( async () => {
			firstNote.resolve( { id: 5 } );
		} );
		await flushPromises();

		// The first write landed a marker; the second goes around it.
		expect( createSuggestion ).toHaveBeenCalledTimes( 2 );
		expect( getContent() ).toMatch(
			/^<mark [^>]*data-suggestion-id="6"[^>]*>Oh, <\/mark>Hello<mark [^>]*data-suggestion-id="5"[^>]*> world<\/mark>$/
		);
		expect( getNotices() ).toEqual( [] );
	} );

	it( 'adds a second edit at the same spot to the first', async () => {
		const { clientId, getContent } = setup();
		createSuggestion.mockResolvedValue( { id: 5 } );

		act( () => {
			// Two compositions in a row: the second starts from the same
			// content, as the first is not in it yet.
			for ( const text of [ '一', '二' ] ) {
				overlayRef.current.requestContentSuggestion( {
					clientId,
					blockName: TEST_BLOCK_NAME,
					prevContent: RichTextData.fromHTMLString( 'Hello' ),
					plan: insertPlan( 5, text ),
				} );
			}
		} );
		await flushPromises();

		expect( getContent() ).toMatch( /^Hello<mark [^>]*>一二<\/mark>$/ );
	} );

	it( 'keeps the edit while offline and adds it on reconnecting', async () => {
		const { clientId, getContent, getNotices } = setup();
		createSuggestion.mockRejectedValueOnce( { code: 'offline_error' } );
		createSuggestion.mockResolvedValue( { id: 5 } );

		act( () => {
			overlayRef.current.requestContentSuggestion( {
				clientId,
				blockName: TEST_BLOCK_NAME,
				prevContent: RichTextData.fromHTMLString( 'Hello' ),
				plan: insertPlan(),
			} );
		} );
		await flushPromises();
		expect( getContent() ).toBe( 'Hello' );
		expect( getNotices()[ 0 ].content ).toContain( 'offline' );

		act( () => {
			window.dispatchEvent( new Event( 'online' ) );
		} );
		await flushPromises();
		expect( getContent() ).toMatch( /^Hello<mark [^>]*> world<\/mark>$/ );
		expect( getNotices() ).toEqual( [] );
	} );

	it( 'abandons the write and trashes the note when content changes mid-flight', async () => {
		const { registry, clientId, getContent, getNotices } = setup();
		const note = deferred();
		createSuggestion.mockReturnValue( note.promise );

		act( () => {
			overlayRef.current.requestContentSuggestion( {
				clientId,
				blockName: TEST_BLOCK_NAME,
				prevContent: RichTextData.fromHTMLString( 'Hello' ),
				plan: insertPlan( 3 ),
			} );
		} );
		await flushPromises();

		// A collaborator (or the typing keyboard) writes while the note POST
		// is in flight.
		act( () => {
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clientId, {
					content: RichTextData.fromHTMLString( 'Goodbye' ),
				} );
		} );

		await act( async () => {
			note.resolve( { id: 7 } );
		} );
		await flushPromises();

		// The stale plan is not written over the peer's content...
		expect( getContent() ).toBe( 'Goodbye' );
		// ...the just-created note is trashed...
		expect( deleteSuggestion ).toHaveBeenCalledWith( { commentId: 7 } );
		// ...and the user is told the edit wasn't captured.
		expect(
			getNotices().some( ( notice ) =>
				notice.content.includes( 'could not be captured' )
			)
		).toBe( true );
	} );

	it( 'trashes earlier notes when a later note of a replace plan fails to open', async () => {
		const { clientId, getContent, getNotices } = setup();
		createSuggestion
			.mockResolvedValueOnce( { id: 11 } )
			// Second note comes back without an id.
			.mockResolvedValueOnce( {} );

		act( () => {
			overlayRef.current.requestContentSuggestion( {
				clientId,
				blockName: TEST_BLOCK_NAME,
				prevContent: RichTextData.fromHTMLString( 'Hello' ),
				plan: {
					kind: 'edit',
					actions: [
						{ type: 'wrap-del', start: 0, end: 5, newNote: true },
						{
							type: 'insert-add',
							text: 'Howdy',
							at: 5,
							newNote: true,
						},
					],
				},
			} );
		} );
		await flushPromises();

		expect( createSuggestion ).toHaveBeenCalledTimes( 2 );
		// The half-created replace plan is rolled back, not orphaned.
		expect( deleteSuggestion ).toHaveBeenCalledWith( { commentId: 11 } );
		expect( getContent() ).toBe( 'Hello' );
		expect(
			getNotices().some( ( notice ) =>
				notice.content.includes( 'could not be captured' )
			)
		).toBe( true );
	} );

	it( 'trashes created notes when a later note POST throws', async () => {
		const { clientId, getContent, getNotices } = setup();
		createSuggestion
			.mockResolvedValueOnce( { id: 21 } )
			.mockRejectedValueOnce( new Error( 'network down' ) );

		act( () => {
			overlayRef.current.requestContentSuggestion( {
				clientId,
				blockName: TEST_BLOCK_NAME,
				prevContent: RichTextData.fromHTMLString( 'Hello' ),
				plan: {
					kind: 'edit',
					actions: [
						{ type: 'wrap-del', start: 0, end: 5, newNote: true },
						{
							type: 'insert-add',
							text: 'Howdy',
							at: 5,
							newNote: true,
						},
					],
				},
			} );
		} );
		await flushPromises();

		expect( deleteSuggestion ).toHaveBeenCalledWith( { commentId: 21 } );
		expect( getContent() ).toBe( 'Hello' );
		expect(
			getNotices().some( ( notice ) =>
				notice.content.includes( 'could not be captured' )
			)
		).toBe( true );
	} );
} );

describe( 'contentKey', () => {
	it( 'returns strings as-is and stringifies rich values', () => {
		expect( contentKey( 'abc' ) ).toBe( 'abc' );
		expect(
			contentKey( RichTextData.fromHTMLString( 'a <em>b</em>' ) )
		).toBe( 'a <em>b</em>' );
		expect( contentKey( undefined ) ).toBe( null );
		expect( contentKey( null ) ).toBe( null );
	} );
} );
