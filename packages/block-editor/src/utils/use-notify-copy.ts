import { useCallback } from '@wordpress/element';
import { store as blocksStore } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import { __, _n, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { store as blockEditorStore } from '../store';

export function useNotifyCopy() {
	const { getBlockName } = useSelect( blockEditorStore );
	const { getBlockType } = useSelect( blocksStore );
	const { createSuccessNotice } = useDispatch( noticesStore );

	return useCallback(
		( eventType: string, selectedBlockClientIds: string[] ) => {
			let notice = '';

			if ( eventType === 'copyStyles' ) {
				notice = __( 'Styles copied to clipboard.' );
			} else if ( selectedBlockClientIds.length === 1 ) {
				const clientId = selectedBlockClientIds[ 0 ];
				// A selected block always has a registered type.
				const title = getBlockType( getBlockName( clientId )! )?.title!;

				if ( eventType === 'copy' ) {
					notice = sprintf(
						// Translators: %s: Name of the block being copied, e.g. "Paragraph".
						__( 'Copied "%s" to clipboard.' ),
						title
					);
				} else {
					notice = sprintf(
						// Translators: %s: Name of the block being cut, e.g. "Paragraph".
						__( 'Moved "%s" to clipboard.' ),
						title
					);
				}
			} else if ( eventType === 'copy' ) {
				notice = sprintf(
					// Translators: %d: Number of blocks being copied.
					_n(
						'Copied %d block to clipboard.',
						'Copied %d blocks to clipboard.',
						selectedBlockClientIds.length
					),
					selectedBlockClientIds.length
				);
			} else {
				notice = sprintf(
					// Translators: %d: Number of blocks being moved.
					_n(
						'Moved %d block to clipboard.',
						'Moved %d blocks to clipboard.',
						selectedBlockClientIds.length
					),
					selectedBlockClientIds.length
				);
			}

			createSuccessNotice( notice, {
				type: 'snackbar',
			} );
		},
		[ createSuccessNotice, getBlockName, getBlockType ]
	);
}

export function useNotifyCutBlocked() {
	const { getBlockName } = useSelect( blockEditorStore );
	const { getBlockType } = useSelect( blocksStore );
	const { createWarningNotice } = useDispatch( noticesStore );

	return useCallback(
		( selectedBlockClientIds: string[] ) => {
			const [ clientId ] = selectedBlockClientIds;
			const notice =
				selectedBlockClientIds.length === 1
					? sprintf(
							// Translators: %s: Name of the block that can't be cut, e.g. "Paragraph".
							__( '"%s" can’t be removed, so it wasn’t cut.' ),
							// A selected block always has a registered type.
							getBlockType( getBlockName( clientId )! )?.title!
						)
					: __(
							'The selection includes a block that can’t be removed, so nothing was cut.'
						);

			createWarningNotice( notice, { type: 'snackbar' } );
		},
		[ createWarningNotice, getBlockName, getBlockType ]
	);
}
