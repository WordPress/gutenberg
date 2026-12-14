import type { MouseEvent } from 'react';
import { useCallback, useMemo, useState } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '../../';
import { skipNextUnsavedChangesWarning } from './skip-warning';

/**
 * An exit the user started while there were unsaved changes.
 */
export interface PendingExit {
	/**
	 * Stays in the editor.
	 */
	cancel: () => void;
	/**
	 * Follows the link. Call it once the changes are saved.
	 */
	exit: () => void;
	/**
	 * Follows the link and discards the unsaved changes, without the
	 * browser asking again.
	 */
	exitWithoutSaving: () => void;
}

export interface ExitWithUnsavedChanges {
	/**
	 * The click handler for a link that leaves the editor.
	 */
	onExitClick: ( event: MouseEvent< HTMLElement > ) => void;
	/**
	 * The exit waiting for the user to save or discard their changes, if any.
	 */
	pendingExit: PendingExit | null;
}

/**
 * Holds back a link that leaves the editor while there are unsaved changes,
 * so that the editor can offer to save them instead of the browser prompt of
 * `UnsavedChangesWarning`.
 *
 * @return The click handler for the link, and the exit it is holding back.
 */
export function useExitWithUnsavedChanges(): ExitWithUnsavedChanges {
	const { __experimentalGetDirtyEntityRecords } = useSelect( coreStore );
	const [ exitUrl, setExitUrl ] = useState< string | null >( null );

	const onExitClick = useCallback(
		( event: MouseEvent< HTMLElement > ) => {
			const { href, target } = event.currentTarget as HTMLAnchorElement;
			// A link that opens elsewhere leaves the editor open.
			const opensElsewhere =
				event.button !== 0 ||
				event.metaKey ||
				event.ctrlKey ||
				event.shiftKey ||
				event.altKey ||
				( !! target && target !== '_self' );
			if ( event.defaultPrevented || ! href || opensElsewhere ) {
				return;
			}
			// Read the dirty records on click, which avoids a subscription.
			if ( __experimentalGetDirtyEntityRecords().length === 0 ) {
				return;
			}
			event.preventDefault();
			setExitUrl( href );
		},
		[ __experimentalGetDirtyEntityRecords ]
	);

	const pendingExit = useMemo( () => {
		if ( exitUrl === null ) {
			return null;
		}
		return {
			cancel: () => setExitUrl( null ),
			exit: () => window.location.assign( exitUrl ),
			exitWithoutSaving: () => {
				skipNextUnsavedChangesWarning();
				window.location.assign( exitUrl );
			},
		};
	}, [ exitUrl ] );

	return { onExitClick, pendingExit };
}
