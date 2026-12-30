import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { createBlock, registerBlockType } from '@wordpress/blocks';
import useAbandonedNoteCleanup from '../use-abandoned-note-cleanup';
import {
	SuggestionSessionProvider,
	useSuggestionSession,
} from '../suggestion-session';

// The editor store pulls in `@wordpress/viewport`, which reads
// `window.matchMedia` while loading.
vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

// The mock factory is hoisted above the imports, so the function it hands
// out has to be created there too.
const { deleteSuggestion } = vi.hoisted( () => ( {
	deleteSuggestion: vi.fn(),
} ) );

vi.mock( import( '../provider' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		useSuggestionsProvider: () =>
			( { deleteSuggestion } ) as unknown as ReturnType<
				typeof actual.useSuggestionsProvider
			>,
	};
} );

const BLOCK = 'test/abandoned-note-cleanup';

registerBlockType( BLOCK, {
	apiVersion: 3,
	title: 'Test block',
	category: 'text',
	attributes: { metadata: { type: 'object' } },
	save: () => null,
} as any );

function setup() {
	const registry = createRegistry();
	registry.register( blockEditorStore );
	const block = createBlock( BLOCK, { metadata: { noteId: [ 5, 6 ] } } );
	registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );
	const captured: any = {};
	function Capture() {
		captured.session = useSuggestionSession();
		captured.cleanup = useAbandonedNoteCleanup();
		return null;
	}
	render(
		<RegistryProvider value={ registry }>
			<SuggestionSessionProvider>
				<Capture />
			</SuggestionSessionProvider>
		</RegistryProvider>
	);
	return { registry, clientId: block.clientId, captured };
}

describe( 'useAbandonedNoteCleanup', () => {
	beforeEach( () => {
		deleteSuggestion.mockReset();
		deleteSuggestion.mockResolvedValue( undefined );
		vi.useFakeTimers( { toFake: [ 'setTimeout', 'clearTimeout' ] } );
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'does not count as something the user did', async () => {
		const { registry, clientId, captured } = setup();
		const before = captured.session.getLastContentCaptureSeq();
		await act( () => captured.cleanup( clientId, [ 5 ] ) );

		expect(
			registry.select( blockEditorStore ).getBlockAttributes( clientId )
				?.metadata
		).toEqual( { noteId: [ 6 ] } );
		expect( captured.session.getLastContentCaptureSeq() ).toBe( before );
	} );

	it( 'retries a failed trash a few times', async () => {
		const { clientId, captured } = setup();
		deleteSuggestion.mockRejectedValue( new Error( 'Offline' ) );
		await act( () => captured.cleanup( clientId, [ 5 ] ) );
		expect( deleteSuggestion ).toHaveBeenCalledTimes( 1 );

		for ( let round = 0; round < 4; round++ ) {
			await act( async () => {
				vi.advanceTimersByTime( 5000 );
			} );
		}
		expect( deleteSuggestion ).toHaveBeenCalledTimes( 3 );
	} );
} );
