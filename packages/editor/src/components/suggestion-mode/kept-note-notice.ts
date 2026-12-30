import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';

/**
 * Say that a withdrawn suggestion left its note behind. Only the person who
 * withdrew it can tell that the note outlived it.
 *
 * @param registry Data registry.
 */
export function notifyNoteKept( registry: any ) {
	registry
		.dispatch( noticesStore )
		.createNotice(
			'info',
			__(
				'Suggestion withdrawn. The note is kept because it has replies.'
			),
			{ type: 'snackbar', isDismissible: true }
		);
}
