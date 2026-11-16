import { store as coreStore } from '@wordpress/core-data';
import type { Navigation } from '@wordpress/core-data';
import { __, _x, sprintf } from '@wordpress/i18n';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { postType } from '.';
import { NAVIGATION_POST_TYPE } from '../../utils/constants';
import { unlock } from '../../lock-unlock';
import type { NavigationMenuEdits } from './types';

const { useHistory } = unlock( routerPrivateApis );

function useDeleteNavigationMenu() {
	const { deleteEntityRecord } = useDispatch( coreStore );
	const { createSuccessNotice, createErrorNotice } =
		useDispatch( noticesStore );
	const history = useHistory();

	const handleDelete = async ( navigationMenu?: Navigation | null ) => {
		const postId = navigationMenu?.id;
		try {
			await deleteEntityRecord(
				'postType',
				postType,
				postId!,
				{
					force: true,
				},
				{
					throwOnError: true,
				}
			);
			createSuccessNotice(
				__( 'Navigation Menu successfully deleted.' ),
				{
					type: 'snackbar',
				}
			);
			history.navigate( '/navigation' );
		} catch ( error ) {
			createErrorNotice(
				sprintf(
					/* translators: %s: error message describing why the navigation menu could not be deleted. */
					__( `Unable to delete Navigation Menu (%s).` ),
					( error as Error )?.message
				),

				{
					type: 'snackbar',
				}
			);
		}
	};

	return handleDelete;
}

function useSaveNavigationMenu() {
	const { getEditedEntityRecord } = useSelect( ( select ) => {
		const { getEditedEntityRecord: getEditedEntityRecordSelector } =
			select( coreStore );

		return {
			getEditedEntityRecord: getEditedEntityRecordSelector,
		};
	}, [] );

	const {
		editEntityRecord,
		__experimentalSaveSpecifiedEntityEdits: saveSpecifiedEntityEdits,
	} = useDispatch( coreStore );

	const { createSuccessNotice, createErrorNotice, createWarningNotice } =
		useDispatch( noticesStore );

	const handleSave = async (
		navigationMenu: Navigation | null | undefined,
		edits: NavigationMenuEdits
	) => {
		if ( ! edits ) {
			return;
		}

		const postId = navigationMenu?.id;
		// Prepare for revert in case of error.
		const originalRecord = getEditedEntityRecord(
			'postType',
			NAVIGATION_POST_TYPE,
			postId
		);

		// Apply the edits.
		editEntityRecord( 'postType', postType, postId, edits );

		const recordPropertiesToSave = Object.keys( edits );

		// Attempt to persist.
		try {
			const savedRecord = ( await saveSpecifiedEntityEdits(
				'postType',
				postType,
				postId,
				recordPropertiesToSave,
				{
					throwOnError: true,
				}
			) ) as Navigation | undefined;

			// WordPress suffixes a published menu's slug when another menu
			// already holds it, see `wp_unique_post_slug()`, which would leave
			// blocks referencing the requested slug pointing at nothing. Say so
			// rather than reporting a plain success.
			if (
				edits.slug &&
				savedRecord &&
				savedRecord.slug !== edits.slug
			) {
				createWarningNotice(
					sprintf(
						/* translators: %s: Navigation Menu slug that was stored instead of the requested one. */
						__(
							'That slug was already in use, so this Navigation Menu was saved as "%s".'
						),
						savedRecord.slug
					),
					{ type: 'snackbar' }
				);
			} else {
				createSuccessNotice( __( 'Renamed Navigation Menu' ), {
					type: 'snackbar',
				} );
			}
		} catch ( error ) {
			// Revert to original in case of error.
			editEntityRecord(
				'postType',
				postType,
				postId,
				originalRecord as object
			);

			createErrorNotice(
				sprintf(
					/* translators: %s: error message describing why the navigation menu could not be renamed. */
					__( `Unable to rename Navigation Menu (%s).` ),
					( error as Error )?.message
				),

				{
					type: 'snackbar',
				}
			);
		}
	};

	return handleSave;
}

function useDuplicateNavigationMenu() {
	const history = useHistory();
	const { saveEntityRecord } = useDispatch( coreStore );

	const { createSuccessNotice, createErrorNotice } =
		useDispatch( noticesStore );

	const handleDuplicate = async ( navigationMenu?: Navigation | null ) => {
		const menuTitle =
			navigationMenu?.title?.rendered || navigationMenu?.slug;

		try {
			const savedRecord = await saveEntityRecord(
				'postType',
				postType,
				{
					title: sprintf(
						/* translators: %s: Navigation menu title */
						_x( '%s (Copy)', 'navigation menu' ),
						menuTitle!
					),
					content: navigationMenu?.content?.raw,
					status: 'publish',
				},
				{
					throwOnError: true,
				}
			);

			if ( savedRecord ) {
				createSuccessNotice( __( 'Duplicated Navigation Menu' ), {
					type: 'snackbar',
				} );
				history.navigate( `/wp_navigation/${ savedRecord.id }` );
			}
		} catch ( error ) {
			createErrorNotice(
				sprintf(
					/* translators: %s: error message describing why the navigation menu could not be deleted. */
					__( `Unable to duplicate Navigation Menu (%s).` ),
					( error as Error )?.message
				),

				{
					type: 'snackbar',
				}
			);
		}
	};

	return handleDuplicate;
}

export default function useNavigationMenuHandlers() {
	return {
		handleDelete: useDeleteNavigationMenu(),
		handleSave: useSaveNavigationMenu(),
		handleDuplicate: useDuplicateNavigationMenu(),
	};
}
