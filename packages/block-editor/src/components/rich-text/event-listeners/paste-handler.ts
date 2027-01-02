import { pasteHandler } from '@wordpress/blocks';
import {
	isEmpty,
	insert,
	create,
	getActiveFormats,
	privateApis as richTextPrivateApis,
} from '@wordpress/rich-text';
import { isURL } from '@wordpress/url';
import { privateApis as composePrivateApis } from '@wordpress/compose';
import type { RefObject } from 'react';
import { store as blockEditorStore } from '../../../store';
import { addActiveFormats } from '../utils';
import { getPasteEventData } from '../../../utils/pasting';
import { unlock } from '../../../lock-unlock';
import { getDropPasteProps, isTextDrop } from './drag-and-drop';
import type {
	RichTextEventListener,
	RichTextEventListenerProps,
} from '../types';

const { subscribeDelegatedListener } = unlock( composePrivateApis );
const { ownsSelection } = unlock( richTextPrivateApis );

/**
 * Keep the clipboard's spacing even when filtering the HTML collapses
 * indentation or turns paragraph boundaries into single line breaks.
 *
 * @param text Plain text from the clipboard.
 * @param html Clipboard HTML, before filtering.
 * @return Rich text with the original spacing.
 */
function createPreformattedValue( text: string, html: string ) {
	const plain = create( { text } );
	if ( ! html ) {
		return plain;
	}

	const content = pasteHandler( {
		HTML: html,
		mode: 'INLINE',
		tagName: 'pre',
	} );
	if ( typeof content !== 'string' ) {
		return plain;
	}
	const rich = create( { html: content } );
	if ( rich.text === text ) {
		return rich;
	}

	// Only transfer formats if the two clipboard representations agree
	// on every non-whitespace character.
	if ( rich.text.replace( /\s/g, '' ) !== text.replace( /\s/g, '' ) ) {
		return plain;
	}

	let offset = 0;
	for ( let i = 0; i < text.length; i++ ) {
		const isSpace = /\s/.test( text[ i ] );
		if ( ! isSpace ) {
			while ( /\s/.test( rich.text[ offset ] ) ) {
				offset++;
			}
		}
		if (
			rich.formats[ offset ] &&
			( ! isSpace || /\s/.test( rich.text[ offset ] ) )
		) {
			plain.formats[ i ] = rich.formats[ offset ];
		}
		if ( ! isSpace ) {
			offset++;
		}
	}
	return plain;
}

/**
 * Creates the paste listener of a field, which also inserts text dropped on
 * it.
 *
 * @param props   Rich text props.
 * @param element The field.
 *
 * @return The listener.
 */
export function createPasteListener(
	props: RefObject< RichTextEventListenerProps >,
	element: HTMLElement
) {
	return function _onPaste( event: ClipboardEvent | DragEvent ) {
		// A drop pastes at the drop point.
		const pasteProps =
			event.type === 'drop'
				? getDropPasteProps(
						props.current,
						element,
						event as DragEvent
					)
				: props.current;

		if ( ! pasteProps ) {
			return;
		}

		const {
			disableFormats,
			onChange,
			value,
			formatTypes,
			tagName,
			onReplace,
			__unstableEmbedURLOnPaste,
			pastePlainText,
			preserveWhiteSpace,
			registry,
		} = pasteProps;

		// The event listener is attached to the window, so we need to check if
		// the target is the element or inside the element. When the editable
		// wrapper holds focus (the selected block supports `editableRoot`),
		// the event targets the wrapper instead; the element then owns the
		// paste when it contains the selection.
		if (
			! element.contains( event.target as Node | null ) &&
			! ownsSelection( element )
		) {
			return;
		}

		if ( event.defaultPrevented ) {
			return;
		}

		// A drop carries its data in `dataTransfer`.
		const { clipboardData = ( event as DragEvent ).dataTransfer } =
			event as ClipboardEvent;
		// Missing clipboard data throws inside, which returns undefined.
		const pasteData = getPasteEventData( {
			clipboardData: clipboardData as DataTransfer,
		} );

		// Some browsers don't support `clipboardData` and paste plain text on
		// their own, so the event has to be left alone for them.
		if ( ! pasteData ) {
			return;
		}

		event.preventDefault();

		// The text is only missing with files, which return below.
		const { plainText, html, files } = pasteData as {
			plainText: string;
			html: string;
			files: File[];
		};

		// Rich text can only paste text; files are placed by the writing flow.
		if ( files.length ) {
			return;
		}

		// Allows us to ask for this information when we get a report.
		// `pasteHandler` also logs this, but we're not using `pasteHandler` in
		// every case.
		window.console.log( 'Received HTML (RichText):\n\n', html );
		window.console.log( 'Received plain text (RichText):\n\n', plainText );

		if ( disableFormats ) {
			onChange( insert( value, plainText ) );
			return;
		}

		// Pasting without clipboard data returned above.
		const isInternal = clipboardData!.getData( 'rich-text' ) === 'true';

		function pasteInline( content: string ) {
			const transformed = formatTypes.reduce(
				( accumulator, { __unstablePasteRule } ) => {
					// Only allow one transform.
					if ( __unstablePasteRule && accumulator === value ) {
						accumulator = __unstablePasteRule( value, {
							html,
							plainText,
						} );
					}

					return accumulator;
				},
				value
			);
			if ( transformed !== value ) {
				onChange( transformed );
			} else {
				const valueToInsert = create( { html: content } );
				addActiveFormats( valueToInsert, getActiveFormats( value ) );
				onChange( insert( value, valueToInsert ) );
			}
		}

		// If the data comes from a rich text instance, we can directly use it
		// without filtering the data. The filters are only meant for externally
		// pasted content and remove inline styles.
		if ( isInternal ) {
			pasteInline( html );
			return;
		}

		if (
			pastePlainText ||
			( tagName === 'pre' && preserveWhiteSpace && plainText )
		) {
			const valueToInsert = pastePlainText
				? create( { text: plainText } )
				: createPreformattedValue( plainText, html );
			addActiveFormats( valueToInsert, getActiveFormats( value ) );
			onChange( insert( value, valueToInsert ) );
			return;
		}

		let mode: 'INLINE' | 'BLOCKS' = 'INLINE';

		const trimmedPlainText = plainText.trim();

		if (
			__unstableEmbedURLOnPaste &&
			isEmpty( value ) &&
			isURL( trimmedPlainText ) &&
			// For the link pasting feature, allow only http(s) protocols.
			/^https?:/.test( trimmedPlainText )
		) {
			mode = 'BLOCKS';
		}

		const content = pasteHandler( {
			HTML: html,
			plainText,
			mode,
			// Fields render HTML tags.
			tagName: tagName as string,
		} );

		if ( typeof content === 'string' ) {
			pasteInline( content );
			return;
		}

		if ( ! content.length || ! onReplace || ! isEmpty( value ) ) {
			return;
		}

		// Record an intermediate paragraph-with-URL state so a single undo
		// after the URL → block transformation restores the pasted link.
		if ( mode === 'BLOCKS' ) {
			pasteInline( html );
			registry
				.dispatch( blockEditorStore )
				.__unstableMarkLastChangeAsPersistent();
		}

		onReplace( content, content.length - 1, -1 );
	};
}

const pasteHandlerListener: RichTextEventListener =
	( props ) => ( element ) => {
		const { defaultView } = element.ownerDocument;

		// Attach the listener to the window so parent elements have the chance to
		// prevent the default behavior.
		return subscribeDelegatedListener(
			defaultView,
			'paste',
			createPasteListener( props, element )
		);
	};

export default pasteHandlerListener;

/**
 * Inserts text dropped on the field the way the field would on paste, as one
 * undo level.
 *
 * @param props Rich text props.
 */
export const drop: RichTextEventListener = ( props ) => ( element ) => {
	const { ownerDocument } = element;
	const onPaste = createPasteListener( props, element );

	// The block drop zones cancel every drag over them, which hides the
	// browser's drop caret and shows the block insertion point instead. An
	// empty field keeps the drop zone, which shows the block is replaced.
	function onDragOver( event: DragEvent ) {
		if (
			element.isContentEditable &&
			! isEmpty( props.current.getValue() ) &&
			// Drag events carry a data transfer.
			isTextDrop( ownerDocument, event.dataTransfer! )
		) {
			event.stopPropagation();
		}
	}

	function onDrop( event: DragEvent ) {
		props.current.registry.batch( () => onPaste( event ) );
	}

	element.addEventListener( 'dragenter', onDragOver );
	element.addEventListener( 'dragover', onDragOver );
	element.addEventListener( 'drop', onDrop );
	return () => {
		element.removeEventListener( 'dragenter', onDragOver );
		element.removeEventListener( 'dragover', onDragOver );
		element.removeEventListener( 'drop', onDrop );
	};
};
