/**
 * Keystrokes that arrive while the note of an earlier one is still being
 * created, against both keyboards mounted together as the editor mounts them.
 */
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
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { store as preferencesStore } from '@wordpress/preferences';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { createBlock, registerBlockType } from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import SuggestionAdditionKeyboard from '../suggestion-addition-keyboard';
import SuggestionDeletionKeyboard from '../suggestion-deletion-keyboard';
import { SuggestionSessionProvider } from '../suggestion-session';
import { registerSuggestionFormat } from '../../inline-suggestions';
import { store as editorStore } from '../../../store';
import { unlock } from '../../../lock-unlock';

// The editor store pulls in `@wordpress/viewport`, which reads
// `window.matchMedia` while loading.
vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

// The mock factory is hoisted above the imports, so the functions it hands
// out have to be created there too.
const { createSuggestion, deleteSuggestion, updateSuggestion } = vi.hoisted(
	() => ( {
		createSuggestion: vi.fn(),
		deleteSuggestion: vi.fn(),
		updateSuggestion: vi.fn(),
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

const BLOCK = 'test/pending-gestures';

// Resolves the note requests made so far, in order.
let resolveNotes: Array< ( note: { id: number } ) => void > = [];

beforeAll( () => {
	registerBlockType( BLOCK, {
		apiVersion: 3,
		title: 'Test block',
		category: 'text',
		attributes: {
			content: { type: 'rich-text' },
			metadata: { type: 'object' },
		},
		save: () => null,
	} as any );
	registerSuggestionFormat();
} );

beforeEach( () => {
	resolveNotes = [];
	createSuggestion.mockReset();
	createSuggestion.mockImplementation(
		() =>
			new Promise( ( resolve ) => {
				resolveNotes.push( resolve );
			} )
	);
	updateSuggestion.mockReset();
	deleteSuggestion.mockReset();
	deleteSuggestion.mockResolvedValue( undefined );
} );

afterEach( () => {
	document.body.innerHTML = '';
} );

/**
 * Mounts both keyboards over a block, with a selection in its field.
 *
 * @param text  The field's text.
 * @param start Selection start.
 * @param end   Selection end.
 * @return Helpers to send input and read the content.
 */
function setup( text: string, start: number, end: number = start ) {
	const registry = createRegistry();
	registry.register( noticesStore );
	registry.register( coreStore );
	registry.register( preferencesStore );
	registry.register( blockEditorStore );
	registry.register( editorStore );
	const block = createBlock( BLOCK, {
		content: RichTextData.fromHTMLString( text ),
	} );
	registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );
	registry.dispatch( editorStore ).setEditedPost( 'post', 7 as any );
	( registry.dispatch( coreStore ) as any ).receiveCurrentUser( { id: 3 } );
	unlock( registry.dispatch( editorStore ) ).setEditorIntent( 'suggest' );

	const wrapper = document.createElement( 'div' );
	wrapper.setAttribute( 'data-block', block.clientId );
	wrapper.setAttribute( 'data-type', BLOCK );
	const editable = document.createElement( 'div' );
	editable.className = 'block-editor-rich-text__editable';
	editable.setAttribute( 'data-wp-block-attribute-key', 'content' );
	const textNode = document.createTextNode( text );
	editable.appendChild( textNode );
	// jsdom does not implement `isContentEditable`.
	Object.defineProperty( editable, 'isContentEditable', { value: true } );
	wrapper.appendChild( editable );
	document.body.appendChild( wrapper );
	document.getSelection()?.setBaseAndExtent( textNode, start, textNode, end );
	registry
		.dispatch( blockEditorStore )
		.selectionChange( block.clientId, 'content', start, end );

	render(
		<RegistryProvider value={ registry }>
			<SuggestionSessionProvider>
				<SuggestionDeletionKeyboard />
				<SuggestionAdditionKeyboard />
			</SuggestionSessionProvider>
		</RegistryProvider>
	);

	const settle = async () => {
		for ( let tick = 0; tick < 10; tick++ ) {
			await Promise.resolve();
		}
	};
	return {
		input: ( inputType: string, data: string | null = null ) =>
			act( async () => {
				editable.dispatchEvent(
					new InputEvent( 'beforeinput', {
						inputType,
						data,
						bubbles: true,
						cancelable: true,
					} )
				);
				await settle();
			} ),
		press: ( key: string ) =>
			act( async () => {
				editable.dispatchEvent(
					new KeyboardEvent( 'keydown', {
						key,
						bubbles: true,
						cancelable: true,
					} )
				);
				await settle();
			} ),
		// Answers the note requests, with ids from 41 up.
		answer: () =>
			act( async () => {
				resolveNotes.forEach( ( resolve, index ) =>
					resolve( { id: 41 + index } )
				);
				await settle();
			} ),
		propose: ( content: string ) =>
			act( () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( block.clientId, {
						metadata: {
							suggestion: {
								type: 'pending-attributes',
								authorId: 3,
								after: { content },
							},
						},
					} );
			} ),
		content: () =>
			String(
				registry
					.select( blockEditorStore )
					.getBlockAttributes( block.clientId )?.content
			),
	};
}

// Suggesting is only offered with the Suggestion mode experiment on.
window.__experimentalSuggestionMode = true;

describe( 'input while a note is being created', () => {
	it( 'takes a just-typed character back with Backspace', async () => {
		const { input, answer, content } = setup( 'Hello', 5 );
		await input( 'insertText', 'X' );
		await input( 'deleteContentBackward' );
		await answer();

		expect( content() ).toBe( 'Hello' );
		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( deleteSuggestion ).toHaveBeenCalledWith( { commentId: 41 } );
	} );

	it( 'keeps typing into the same suggestion after a Backspace', async () => {
		const { input, answer, content } = setup( 'Hello', 5 );
		await input( 'insertText', 'a' );
		await input( 'insertText', '👍' );
		await input( 'deleteContentBackward' );
		await input( 'insertText', 'b' );
		await answer();

		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( content() ).toMatch( /^Hello<mark [^>]*>ab<\/mark>$/ );
	} );

	it( 'removes the last typed word on a word delete', async () => {
		const { input, answer, content } = setup( 'Hello', 5 );
		for ( const character of ' one two' ) {
			await input( 'insertText', character );
		}
		await input( 'deleteWordBackward' );
		await answer();

		expect( content() ).toMatch( /^Hello<mark [^>]*> one <\/mark>$/ );
	} );

	it( 'reaches the existing text once the typed text is gone', async () => {
		const { input, answer, content } = setup( 'Hello', 5 );
		await input( 'insertText', 'X' );
		await input( 'deleteContentBackward' );
		await input( 'deleteContentBackward' );
		await answer();

		expect( content() ).toMatch( /^Hell<mark [^>]*>o<\/mark>$/ );
	} );

	it( 'leaves the replaced text marked when its replacement is taken back', async () => {
		const { input, answer, content } = setup( 'Hello', 0, 5 );
		await input( 'insertText', 'X' );
		await input( 'deleteContentBackward' );
		await answer();

		expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
		expect( content() ).toMatch(
			/^<mark [^>]*class="wp-suggestion-del"[^>]*>Hello<\/mark>$/
		);
		expect(
			updateSuggestion.mock.calls[ 0 ][ 0 ].operations[ 0 ].suggestionType
		).toBe( 'del' );
	} );

	it( 'takes the text back on the key press, ahead of a block merge', async () => {
		const { input, press, answer, content } = setup( 'Hello', 0 );
		await input( 'insertText', 'a' );
		await input( 'insertText', 'b' );
		await press( 'Backspace' );
		await answer();

		expect( content() ).toMatch( /^<mark [^>]*>a<\/mark>Hello$/ );
	} );

	it( 'marks a selection deleted twice only once', async () => {
		const { input, answer, content } = setup( 'Hello', 0, 5 );
		await input( 'deleteContentBackward' );
		await input( 'deleteContentBackward' );
		await answer();

		expect( content().match( /<mark/g ) ).toHaveLength( 1 );
		expect( deleteSuggestion ).toHaveBeenCalledWith( { commentId: 42 } );
	} );

	it( 'leaves an attribute that has a proposal to the block', async () => {
		const { propose, input } = setup( 'Hello', 5 );
		propose( 'Hello world' );
		await input( 'insertText', 'X' );
		await input( 'deleteContentBackward' );

		expect( createSuggestion ).not.toHaveBeenCalled();
	} );
} );
