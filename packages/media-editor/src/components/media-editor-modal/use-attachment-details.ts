import { useEffect } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as noticesStore } from '@wordpress/notices';
import { __ } from '@wordpress/i18n';
import type { Field, Form } from '@wordpress/dataviews';
import type { Media } from '../media-editor-provider';
import { MEDIA_EDITOR_NOTICES_CONTEXT } from '../media-editor/use-save-media-editor';
import { store as mediaEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

const KIND = 'postType';
const NAME = 'attachment';
const EMPTY_FIELDS: Field< Media >[] = [];

/**
 * Turns a rejection into a message the modal can show. A failed `apiFetch`
 * rejects with a plain `{ code, message, data }` object rather than an
 * `Error`, so the server's own message is used when there is one.
 *
 * @param value The rejection.
 */
function toMessage( value: unknown ): string {
	const message = ( value as { message?: unknown } )?.message;
	return typeof message === 'string' && message.trim()
		? message
		: __( "The media fields didn't load. Reload the page to try again." );
}

/**
 * The fields registered on the server for attachments, with the JavaScript
 * parts of their script modules merged in. Resolved through the
 * `core/media-editor` store the first time a modal without `fields` opens,
 * then shared by every later open on the page.
 *
 * @param enabled Whether to request the fields. The hook is inert when the
 *                host passes its own.
 */
export function useAttachmentFields( enabled: boolean ): Field< Media >[] {
	const { fields, error } = useSelect(
		( select ) => {
			if ( ! enabled ) {
				return { fields: EMPTY_FIELDS, error: undefined };
			}
			const { getEntityFields, getResolutionError } =
				select( mediaEditorStore );
			return {
				fields: getEntityFields( KIND, NAME ) as Field< Media >[],
				error: getResolutionError( 'getEntityFields', [
					KIND,
					NAME,
				] ) as unknown,
			};
		},
		[ enabled ]
	);

	// A failed request would otherwise leave an empty Details panel without
	// a word. The notice lands in the modal's own snackbar region.
	const { createErrorNotice } = useDispatch( noticesStore );
	useEffect( () => {
		if ( error ) {
			createErrorNotice( toMessage( error ), {
				type: 'snackbar',
				id: 'media-editor-attachment-fields',
				context: MEDIA_EDITOR_NOTICES_CONTEXT,
			} );
		}
	}, [ createErrorNotice, error ] );

	return fields;
}

/**
 * The form the attachment fields are laid out with, from the attachment view
 * configuration on the server. Undefined until it resolves, and if it fails,
 * in which case the modal lays the fields out with its own default form.
 *
 * @param enabled Whether to request the form. The hook is inert when the
 *                host passes its own.
 */
export function useAttachmentForm( enabled: boolean ): Form | undefined {
	return useSelect(
		( select ) => {
			if ( ! enabled ) {
				return undefined;
			}
			// The modal only renders a form, so it requests the `form` of
			// the view configuration alone.
			return unlock( select( coreStore ) ).getViewConfig( KIND, NAME, {
				fields: 'form',
			} )?.form;
		},
		[ enabled ]
	);
}
