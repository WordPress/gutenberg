import { __unstableSerializeAndClean } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { store as coreStore } from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import { __, _x, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';

const POST_TYPE = 'wp_navigation';

interface EditedNavigationMenu {
	title?: string;
	status?: string;
	content?: string | ( ( args: { blocks?: Block[] } ) => string );
	blocks?: Block[];
}

/**
 * Returns the message of a rejected request. A REST error is a plain object
 * with a `message`, and other rejections may carry none.
 *
 * @param error The rejection.
 * @return The message, or a generic one.
 */
export function getErrorMessage( error: unknown ): string {
	if (
		error &&
		typeof error === 'object' &&
		'message' in error &&
		typeof error.message === 'string' &&
		error.message
	) {
		return error.message;
	}
	return __( 'An unknown error occurred.' );
}

/**
 * Returns the serialized content of a Navigation Menu, including edits that
 * haven't been saved yet. Replicates the logic of `getEditedPostContent()`.
 *
 * @param record The edited Navigation Menu record.
 * @return The menu's content.
 */
export function getEditedMenuContent( record: EditedNavigationMenu ): string {
	const { content, blocks } = record;
	if ( typeof content === 'function' ) {
		return content( { blocks } );
	}
	if ( blocks ) {
		// Parsed blocks are the source of truth when they exist.
		return __unstableSerializeAndClean( blocks );
	}
	return content ?? '';
}

/**
 * Actions on the Navigation Menu that a Navigation block uses: rename,
 * duplicate and delete. Each one shows a notice with its outcome.
 *
 * @param menuId The ID of the Navigation Menu.
 * @return The permissions for each action, and the actions.
 */
export default function useNavigationMenuActions( menuId?: number | null ) {
	const { canRename, canDelete } = useSelect(
		( select ) => {
			if ( ! menuId ) {
				return { canRename: false, canDelete: false };
			}
			const { canUser } = select( coreStore );
			const resource = { kind: 'postType', name: POST_TYPE, id: menuId };
			return {
				canRename: !! canUser( 'update', resource ),
				canDelete: !! canUser( 'delete', resource ),
			};
		},
		[ menuId ]
	);

	const { getEditedEntityRecord } = useSelect( coreStore );
	const {
		editEntityRecord,
		saveEntityRecord,
		deleteEntityRecord,
		__experimentalSaveSpecifiedEntityEdits: saveSpecifiedEntityEdits,
	} = useDispatch( coreStore );
	const { createSuccessNotice, createErrorNotice } =
		useDispatch( noticesStore );

	const getEditedMenu = () =>
		getEditedEntityRecord(
			'postType',
			POST_TYPE,
			menuId!
		) as unknown as EditedNavigationMenu;

	/**
	 * Saves a new title for the menu, leaving its other edits unsaved.
	 *
	 * @param title The new title.
	 * @return Whether the menu was renamed.
	 */
	const renameMenu = async ( title: string ): Promise< boolean > => {
		if ( ! menuId ) {
			return false;
		}
		const previousTitle = getEditedMenu()?.title;
		editEntityRecord( 'postType', POST_TYPE, menuId, { title } );
		try {
			await saveSpecifiedEntityEdits(
				'postType',
				POST_TYPE,
				menuId,
				[ 'title' ],
				{ throwOnError: true }
			);
			createSuccessNotice( __( 'Renamed Navigation Menu' ), {
				type: 'snackbar',
			} );
			return true;
		} catch ( error ) {
			editEntityRecord( 'postType', POST_TYPE, menuId, {
				title: previousTitle,
			} );
			createErrorNotice(
				sprintf(
					/* translators: %s: error message describing why the navigation menu could not be renamed. */
					__( 'Unable to rename Navigation Menu (%s).' ),
					getErrorMessage( error )
				),
				{ type: 'snackbar' }
			);
			return false;
		}
	};

	/**
	 * Creates a copy of the menu, with its unsaved edits.
	 *
	 * @return The ID of the copy, or `undefined` if it couldn't be created.
	 */
	const duplicateMenu = async (): Promise< number | undefined > => {
		if ( ! menuId ) {
			return undefined;
		}
		const menu = getEditedMenu();
		try {
			const savedRecord = await saveEntityRecord(
				'postType',
				POST_TYPE,
				{
					title: sprintf(
						/* translators: %s: Navigation menu title */
						_x( '%s (Copy)', 'navigation menu' ),
						menu?.title || __( 'Untitled menu' )
					),
					content: getEditedMenuContent( menu ?? {} ),
					status: menu?.status === 'draft' ? 'draft' : 'publish',
				},
				{ throwOnError: true }
			);
			createSuccessNotice( __( 'Duplicated Navigation Menu' ), {
				type: 'snackbar',
			} );
			return savedRecord?.id as number | undefined;
		} catch ( error ) {
			createErrorNotice(
				sprintf(
					/* translators: %s: error message describing why the navigation menu could not be duplicated. */
					__( 'Unable to duplicate Navigation Menu (%s).' ),
					getErrorMessage( error )
				),
				{ type: 'snackbar' }
			);
			return undefined;
		}
	};

	/**
	 * Deletes the menu permanently.
	 *
	 * @return Whether the menu was deleted.
	 */
	const deleteMenu = async (): Promise< boolean > => {
		if ( ! menuId ) {
			return false;
		}
		try {
			await deleteEntityRecord(
				'postType',
				POST_TYPE,
				menuId,
				{ force: true },
				{ throwOnError: true }
			);
			createSuccessNotice(
				__( 'Navigation Menu successfully deleted.' ),
				{ type: 'snackbar' }
			);
			return true;
		} catch ( error ) {
			createErrorNotice(
				sprintf(
					/* translators: %s: error message describing why the navigation menu could not be deleted. */
					__( 'Unable to delete Navigation Menu (%s).' ),
					getErrorMessage( error )
				),
				{ type: 'snackbar' }
			);
			return false;
		}
	};

	return {
		canRename,
		canDelete,
		renameMenu,
		duplicateMenu,
		deleteMenu,
	};
}
