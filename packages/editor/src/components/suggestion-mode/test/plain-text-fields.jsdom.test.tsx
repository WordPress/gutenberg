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
import { createBlock, getBlockType } from '@wordpress/blocks';
import { __experimentalGetCoreBlocks } from '@wordpress/block-library';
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

// The mock factory is hoisted above the imports, so the function it hands
// out has to be created there too.
const { createSuggestion } = vi.hoisted( () => ( {
	createSuggestion: vi.fn(),
} ) );

vi.mock( import( '../provider' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		useSuggestionsProvider: () =>
			( {
				createSuggestion,
				updateSuggestion: vi.fn(),
				deleteSuggestion: vi.fn(),
			} ) as unknown as ReturnType<
				typeof actual.useSuggestionsProvider
			>,
	};
} );

const TEXT = 'Find it';

beforeAll( () => {
	for ( const name of [ 'core/search', 'core/paragraph' ] ) {
		if ( ! getBlockType( name ) ) {
			__experimentalGetCoreBlocks()
				.find( ( block: any ) => block.name === name )
				?.init();
		}
	}
	registerSuggestionFormat();
} );

beforeEach( () => {
	createSuggestion.mockReset();
	createSuggestion.mockResolvedValue( { id: 42 } );
} );

afterEach( () => {
	document.body.innerHTML = '';
} );

/**
 * Mounts both text keyboards in Suggestion mode over one block, with the
 * canvas markup of one of its fields.
 *
 * @param name         Block name.
 * @param attributeKey The field's attribute.
 * @param start        Selection start.
 * @param end          Selection end.
 * @return The field's element, and a reader for the attribute's value.
 */
function mount(
	name: string,
	attributeKey: string,
	start: number,
	end: number
) {
	const block = createBlock( name, { [ attributeKey ]: TEXT } );
	const registry = createRegistry();
	registry.register( noticesStore );
	registry.register( coreStore );
	registry.register( preferencesStore );
	registry.register( blockEditorStore );
	registry.register( editorStore );
	registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );
	registry.dispatch( editorStore ).setEditedPost( 'post', 7 as any );
	( registry.dispatch( coreStore ) as any ).receiveCurrentUser( { id: 3 } );
	unlock( registry.dispatch( editorStore ) ).setEditorIntent( 'suggest' );

	const wrapper = document.createElement( 'div' );
	wrapper.setAttribute( 'data-block', block.clientId );
	wrapper.setAttribute( 'data-type', name );
	const editable = document.createElement( 'div' );
	editable.className = 'block-editor-rich-text__editable';
	editable.setAttribute( 'data-wp-block-attribute-key', attributeKey );
	const textNode = document.createTextNode( TEXT );
	editable.appendChild( textNode );
	// jsdom does not implement `isContentEditable`.
	Object.defineProperty( editable, 'isContentEditable', { value: true } );
	wrapper.appendChild( editable );
	document.body.appendChild( wrapper );
	document.getSelection()?.setBaseAndExtent( textNode, start, textNode, end );

	registry
		.dispatch( blockEditorStore )
		.selectionChange( block.clientId, attributeKey, start, end );

	render(
		<RegistryProvider value={ registry }>
			<SuggestionSessionProvider>
				<SuggestionAdditionKeyboard />
				<SuggestionDeletionKeyboard />
			</SuggestionSessionProvider>
		</RegistryProvider>
	);

	return {
		editable,
		getValue: () =>
			String(
				registry
					.select( blockEditorStore )
					.getBlockAttributes( block.clientId )?.[ attributeKey ]
			),
	};
}

async function dispatch( editable: HTMLElement, event: Event ) {
	await act( async () => {
		editable.dispatchEvent( event );
		// A marker is written once the note request resolves.
		for ( let tick = 0; tick < 10; tick++ ) {
			await Promise.resolve();
		}
	} );
	return event;
}

const beforeInput = ( inputType: string, data?: string ) =>
	new InputEvent( 'beforeinput', {
		inputType,
		data,
		bubbles: true,
		cancelable: true,
	} );

function clipboardEvent( type: 'cut' | 'paste', text = '' ) {
	const event = new Event( type, { bubbles: true, cancelable: true } );
	Object.defineProperty( event, 'clipboardData', {
		value: {
			getData: ( format: string ) =>
				format === 'text/plain' ? text : '',
			setData: vi.fn(),
		},
	} );
	return event;
}

// Suggesting is only offered with the Suggestion mode experiment on.
window.__experimentalSuggestionMode = true;

const END = TEXT.length;
const GESTURES: Array< [ string, number, number, () => Event ] > = [
	[ 'typing', END, END, () => beforeInput( 'insertText', '!' ) ],
	[ 'typing over', 0, 4, () => beforeInput( 'insertText', '!' ) ],
	[ 'pasting', END, END, () => clipboardEvent( 'paste', 'now' ) ],
	[ 'Backspace', END, END, () => beforeInput( 'deleteContentBackward' ) ],
	[ 'Delete', 0, 0, () => beforeInput( 'deleteContentForward' ) ],
	[ 'deleting a word', END, END, () => beforeInput( 'deleteWordBackward' ) ],
	[
		'deleting a selection',
		0,
		4,
		() => beforeInput( 'deleteContentBackward' ),
	],
	[ 'cutting', 0, 4, () => clipboardEvent( 'cut' ) ],
];

describe( 'text keyboards in a field that stores plain text', () => {
	it.each( GESTURES )(
		'leave %s to the block',
		async ( _gesture, start, end, createEvent ) => {
			const { editable, getValue } = mount(
				'core/search',
				'label',
				start,
				end
			);

			const event = await dispatch( editable, createEvent() );

			// The native edit reaches the block's own `onChange`, which the
			// overlay turns into an attribute suggestion.
			expect( event.defaultPrevented ).toBe( false );
			expect( createSuggestion ).not.toHaveBeenCalled();
			expect( getValue() ).toBe( TEXT );
		}
	);

	// The paste pipeline logs what it converts, so pasting into rich text is
	// left to the end-to-end suite.
	it.each( GESTURES.filter( ( [ gesture ] ) => gesture !== 'pasting' ) )(
		'still mark %s in rich text',
		async ( _gesture, start, end, createEvent ) => {
			const { editable, getValue } = mount(
				'core/paragraph',
				'content',
				start,
				end
			);

			const event = await dispatch( editable, createEvent() );

			expect( event.defaultPrevented ).toBe( true );
			expect( createSuggestion ).toHaveBeenCalledTimes( 1 );
			expect( getValue() ).toContain( 'data-suggestion-id="42"' );
		}
	);
} );
