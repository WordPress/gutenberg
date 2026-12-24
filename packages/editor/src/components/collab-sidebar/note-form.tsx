import { useState } from '@wordpress/element';
import type { ComponentProps, KeyboardEvent, SyntheticEvent } from 'react';
import {
	__experimentalTruncate as Truncate,
	Button as WCButton,
} from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import { useInstanceId } from '@wordpress/compose';
import {
	displayShortcut,
	isKeyboardEvent,
	withIgnoreIMEEvents,
} from '@wordpress/keycodes';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import { sanitizeNoteContent } from './utils/display';
import noteMentionCompleter from './note-mention-completer';
/*
 * The rich text form field wires `@wordpress/rich-text` into the presentational
 * `ContentEditableControl` shell from `@wordpress/components`. The notes
 * sidebar is its only consumer, so it lives next to it.
 */
import RichTextControl from './rich-text-control';
import type { ThreadRecord } from './hooks';

/*
 * `@` mentions are not on this list: the completer inserts a mention as a
 * `<span class="wp-note-mention user-N">` chip, which rich text preserves as
 * unregistered markup, so no format is involved and the Link UI never picks a
 * mention up as an editable link.
 */
const ALLOWED_NOTE_FORMATS = [
	'core/bold',
	'core/italic',
	'core/link',
	'core/code',
];

const NOTE_COMPLETERS = [ noteMentionCompleter ];

export function NoteForm( {
	onSubmit,
	onCancel,
	onChange,
	note,
	labels,
	initialValue = note?.content?.raw ?? '',
}: {
	onSubmit: ( value: string ) => Promise< unknown >;
	onCancel: ( event: SyntheticEvent ) => void;
	onChange?: ( value: string ) => void;
	note?: ThreadRecord;
	labels?: {
		input?: string;
		placeholder?: string;
		submit?: string;
	};
	initialValue?: string;
} ) {
	const [ inputComment, setInputComment ] = useState( initialValue );
	const [ isSubmitting, setIsSubmitting ] = useState( false );

	function updateComment( value: string ) {
		setInputComment( value );
		onChange?.( value );
	}

	const inputId = useInstanceId( NoteForm, 'comment-input' );
	const trimmedPlainText = sanitizeNoteContent( stripHTML( inputComment ) );
	const isDisabled =
		isSubmitting ||
		inputComment === note?.content?.raw ||
		! trimmedPlainText.length;

	async function submit() {
		if ( isDisabled ) {
			return;
		}
		setIsSubmitting( true );

		/*
		 * The note actions resolve with the saved record on success and
		 * `undefined` on failure (they surface their own error notice),
		 * so only discard the content once the save actually succeeded.
		 */
		const result = await onSubmit( inputComment );
		if ( result ) {
			updateComment( '' );
		}

		setIsSubmitting( false );
	}

	return (
		<Stack
			className="editor-collab-sidebar-panel__note-form"
			direction="column"
			gap="lg"
			render={ <form /> }
			onSubmit={ ( event ) => {
				event.preventDefault();
				submit();
			} }
			onKeyDown={ withIgnoreIMEEvents(
				( event: KeyboardEvent< HTMLElement > ) => {
					if ( isKeyboardEvent.primary( event, 'Enter' ) ) {
						event.preventDefault();
						submit();
						return;
					}

					if ( event.key === 'Escape' && ! event.defaultPrevented ) {
						event.preventDefault();
						// Passing event for reply forms.
						onCancel( event );
					}
				}
			) }
		>
			<RichTextControl
				id={ inputId }
				label={ labels?.input ?? __( 'Note' ) }
				hideLabelFromVision
				value={ inputComment }
				onChange={ updateComment }
				disabled={ isSubmitting }
				placeholder={ labels?.placeholder }
				allowedFormats={ ALLOWED_NOTE_FORMATS }
				completers={
					NOTE_COMPLETERS as unknown as ComponentProps<
						typeof RichTextControl
					>[ 'completers' ]
				}
				focusOnMount={ !! note }
			/>
			<Stack
				direction="row"
				align="center"
				justify="flex-end"
				gap="sm"
				wrap="wrap"
			>
				<WCButton
					size="compact"
					variant="tertiary"
					onClick={ onCancel }
					shortcut="Escape"
				>
					<Truncate>{ __( 'Cancel' ) }</Truncate>
				</WCButton>
				<WCButton
					size="compact"
					accessibleWhenDisabled
					variant="primary"
					type="submit"
					disabled={ isDisabled }
					shortcut={ displayShortcut.primary( 'Enter' ) }
				>
					<Truncate>{ labels?.submit ?? __( 'Add note' ) }</Truncate>
				</WCButton>
			</Stack>
		</Stack>
	);
}
