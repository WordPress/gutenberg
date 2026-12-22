import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { store as interfaceStore } from '@wordpress/interface';
import { getWidgetIdFromBlock } from '@wordpress/widgets';
import { store as coreStore } from '@wordpress/core-data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import type { Block } from '@wordpress/blocks';
import type { BatchRequest, Sidebar, Widget } from '@wordpress/core-data';
import { transformBlockToWidget } from './transformers';
import {
	buildWidgetAreaPostId,
	buildWidgetAreasQuery,
	createStubPost,
	KIND,
	POST_TYPE,
	WIDGET_AREA_ENTITY_TYPE,
} from './utils';
import { STORE_NAME as editWidgetsStoreName } from './constants';
import type { EditWidgetsThunkArgs, InsertionPoint, StubPost } from './types';

/**
 * Persists a stub post with given ID to core data store. The post is meant to be in-memory only and
 * shouldn't be saved via the API.
 *
 * @param id     Post ID.
 * @param blocks Blocks the post should consist of.
 * @return The post object.
 */
export const persistStubPost =
	( id: string, blocks: Block[] ) =>
	( { registry }: EditWidgetsThunkArgs ) => {
		const stubPost = createStubPost( id, blocks );
		registry
			.dispatch( coreStore )
			.receiveEntityRecords(
				KIND,
				POST_TYPE,
				stubPost,
				{ id: stubPost.id },
				false
			);
		return stubPost;
	};

/**
 * Converts all the blocks from edited widget areas into widgets,
 * and submits a batch request to save everything at once.
 *
 * Creates a snackbar notice on either success or error.
 *
 * @return An action creator.
 */
export const saveEditedWidgetAreas =
	() =>
	async ( { select, dispatch, registry }: EditWidgetsThunkArgs ) => {
		const editedWidgetAreas = select.getEditedWidgetAreas();
		if ( ! editedWidgetAreas?.length ) {
			return;
		}
		try {
			await dispatch.saveWidgetAreas( editedWidgetAreas );
			registry
				.dispatch( noticesStore )
				.createSuccessNotice( __( 'Widgets saved.' ), {
					type: 'snackbar',
				} );
		} catch ( e ) {
			registry.dispatch( noticesStore ).createErrorNotice(
				sprintf(
					/* translators: %s: The error message. */
					__( 'There was an error. %s' ),
					( e as Error ).message
				),
				{
					type: 'snackbar',
				}
			);
		}
	};

/**
 * Converts all the blocks from specified widget areas into widgets,
 * and submits a batch request to save everything at once.
 *
 * @param widgetAreas Widget areas to save.
 * @return An action creator.
 */
export const saveWidgetAreas =
	( widgetAreas: Sidebar[] ) =>
	async ( { dispatch, registry }: EditWidgetsThunkArgs ) => {
		try {
			for ( const widgetArea of widgetAreas ) {
				await dispatch.saveWidgetArea( widgetArea.id );
			}
		} finally {
			// saveEditedEntityRecord resets the resolution status, let's fix it manually.
			await registry
				.dispatch( coreStore )
				.finishResolution( 'getEntityRecords', [
					KIND,
					WIDGET_AREA_ENTITY_TYPE,
					buildWidgetAreasQuery(),
				] );
		}
	};

/**
 * Converts all the blocks from a widget area specified by ID into widgets,
 * and submits a batch request to save everything at once.
 *
 * @param widgetAreaId ID of the widget area to process.
 * @return An action creator.
 */
export const saveWidgetArea =
	( widgetAreaId: string ) =>
	async ( { select, registry }: EditWidgetsThunkArgs ) => {
		const widgets = select.getWidgets();

		const post = registry
			.select( coreStore )
			.getEditedEntityRecord(
				KIND,
				POST_TYPE,
				buildWidgetAreaPostId( widgetAreaId )
			) as unknown as StubPost;

		// Get all widgets from this area
		const areaWidgets = Object.values( widgets ).filter(
			( { sidebar } ) => sidebar === widgetAreaId
		);

		// Remove all duplicate reference widget instances for legacy widgets.
		// Why? We filter out the widgets with duplicate IDs to prevent adding more than one instance of a widget
		// implemented using a function. WordPress doesn't support having more than one instance of these, if you try to
		// save multiple instances of these in different sidebars you will run into undefined behaviors.
		const usedReferenceWidgets: unknown[] = [];
		const widgetsBlocks = post.blocks.filter( ( block ) => {
			const { id } = block.attributes;

			if ( block.name === 'core/legacy-widget' && id ) {
				if ( usedReferenceWidgets.includes( id ) ) {
					return false;
				}
				usedReferenceWidgets.push( id );
			}
			return true;
		} );

		// Determine which widgets have been deleted. We can tell if a widget is
		// deleted and not just moved to a different area by looking to see if
		// getWidgetAreaForWidgetId() finds something.
		const deletedWidgets = [];
		for ( const widget of areaWidgets ) {
			const widgetsNewArea = select.getWidgetAreaForWidgetId( widget.id );
			if ( ! widgetsNewArea ) {
				deletedWidgets.push( widget );
			}
		}

		const batchMeta = [];
		const batchTasks: BatchRequest[] = [];
		const sidebarWidgetsIds = [];
		const claimedWidgetIds = new Set();
		for ( let i = 0; i < widgetsBlocks.length; i++ ) {
			const block = widgetsBlocks[ i ];
			let widgetId = getWidgetIdFromBlock( block );

			// Splitting a block, e.g. pressing Enter in the middle of a
			// paragraph, copies all of its attributes to the new block,
			// including the widget ID, and the new block can then be moved to
			// another widget area. Only the first block with a given ID, in the
			// first widget area that holds it, updates that widget. Any other
			// block with the same ID is saved as a new widget.
			if ( widgetId ) {
				if (
					claimedWidgetIds.has( widgetId ) ||
					select.getWidgetAreaForWidgetId( widgetId )?.id !==
						widgetAreaId
				) {
					widgetId = undefined;
					// Drop the duplicate ID now, so nothing reads it before the
					// new widget's ID is written back after the batch.
					delete block.attributes.__internalWidgetId;
				} else {
					claimedWidgetIds.add( widgetId );
				}
			}

			const oldWidget = widgets[ widgetId! ];
			const widget = transformBlockToWidget( block, oldWidget );

			// We'll replace the null widgetId after save, but we track it here
			// since order is important.
			sidebarWidgetsIds.push( widgetId );

			// Check oldWidget as widgetId might refer to an ID which has been
			// deleted, e.g. if a deleted block is restored via undo after saving.
			if ( oldWidget ) {
				// Update an existing widget.
				registry.dispatch( coreStore ).editEntityRecord(
					'root',
					'widget',
					widgetId,
					{
						...widget,
						sidebar: widgetAreaId,
					},
					{ undoIgnore: true }
				);

				const hasEdits = registry
					.select( coreStore )
					.hasEditsForEntityRecord( 'root', 'widget', widgetId );

				if ( ! hasEdits ) {
					continue;
				}

				batchTasks.push( ( { saveEditedEntityRecord } ) =>
					saveEditedEntityRecord( 'root', 'widget', widgetId )
				);
			} else {
				// Create a new widget.
				batchTasks.push( ( { saveEntityRecord } ) =>
					saveEntityRecord( 'root', 'widget', {
						...widget,
						sidebar: widgetAreaId,
					} )
				);
			}

			batchMeta.push( {
				block,
				position: i,
				clientId: block.clientId,
			} );
		}
		for ( const widget of deletedWidgets ) {
			batchTasks.push( ( { deleteEntityRecord } ) =>
				deleteEntityRecord( 'root', 'widget', widget.id, {
					force: true,
				} )
			);
		}

		const records = ( await registry
			.dispatch( coreStore )
			.__experimentalBatch( batchTasks ) ) as Widget[];
		const preservedRecords = records.filter(
			( record ) => ! record.hasOwnProperty( 'deleted' )
		);

		const failedWidgetNames = [];

		for ( let i = 0; i < preservedRecords.length; i++ ) {
			const widget = preservedRecords[ i ];
			const { block, position } = batchMeta[ i ];

			// Set __internalWidgetId on the block. This will be persisted to the
			// store when we dispatch receiveEntityRecords( post ) below.
			block.attributes.__internalWidgetId = widget.id;

			const error = registry
				.select( coreStore )
				.getLastEntitySaveError( 'root', 'widget', widget.id );
			if ( error ) {
				failedWidgetNames.push( block.attributes?.name || block?.name );
			}

			if ( ! sidebarWidgetsIds[ position ] ) {
				sidebarWidgetsIds[ position ] = widget.id;
			}
		}

		if ( failedWidgetNames.length ) {
			throw new Error(
				sprintf(
					/* translators: %s: List of widget names */
					__( 'Could not save the following widgets: %s.' ),
					failedWidgetNames.join( ', ' )
				)
			);
		}

		registry.dispatch( coreStore ).editEntityRecord(
			KIND,
			WIDGET_AREA_ENTITY_TYPE,
			widgetAreaId,
			{
				widgets: sidebarWidgetsIds,
			},
			{ undoIgnore: true }
		);

		// Sidebar and widget requests can both rewrite the sidebar lists. Finish
		// this write before saveWidgetAreas starts saving the next area.
		await registry
			.dispatch( coreStore )
			.saveEditedEntityRecord(
				KIND,
				WIDGET_AREA_ENTITY_TYPE,
				widgetAreaId,
				{
					throwOnError: true,
				}
			);

		registry
			.dispatch( coreStore )
			.receiveEntityRecords( KIND, POST_TYPE, post, undefined );
	};

/**
 * Sets the clientId stored for a particular widgetId.
 *
 * @param clientId Client id.
 * @param widgetId Widget id.
 *
 * @return Action.
 */
export function setWidgetIdForClientId( clientId: string, widgetId: string ) {
	return {
		type: 'SET_WIDGET_ID_FOR_CLIENT_ID',
		clientId,
		widgetId,
	};
}

/**
 * Sets the open state of all the widget areas.
 *
 * @param widgetAreasOpenState The open states of all the widget areas.
 *
 * @return Action.
 */
export function setWidgetAreasOpenState(
	widgetAreasOpenState: Record< string, boolean >
) {
	return {
		type: 'SET_WIDGET_AREAS_OPEN_STATE',
		widgetAreasOpenState,
	};
}

/**
 * Sets the open state of the widget area.
 *
 * @param clientId The clientId of the widget area.
 * @param isOpen   Whether the widget area should be opened.
 *
 * @return Action.
 */
export function setIsWidgetAreaOpen( clientId: string, isOpen: boolean ) {
	return {
		type: 'SET_IS_WIDGET_AREA_OPEN',
		clientId,
		isOpen,
	};
}

/**
 * Returns an action object used to open/close the inserter.
 *
 * @param          value                Whether the inserter should be
 *                                      opened (true) or closed (false).
 *                                      To specify an insertion point,
 *                                      use an object.
 * @param {string} value.rootClientId   The root client ID to insert at.
 * @param {number} value.insertionIndex The index to insert at.
 *
 * @return Action object.
 */
export function setIsInserterOpened( value: boolean | InsertionPoint ) {
	return {
		type: 'SET_IS_INSERTER_OPENED',
		value,
	};
}

/**
 * Returns an action object used to open/close the list view.
 *
 * @param isOpen A boolean representing whether the list view should be opened or closed.
 * @return Action object.
 */
export function setIsListViewOpened( isOpen: boolean ) {
	return {
		type: 'SET_IS_LIST_VIEW_OPENED',
		isOpen,
	};
}

/**
 * Returns an action object signalling that the user closed the sidebar.
 *
 * @return Action creator.
 */
export const closeGeneralSidebar =
	() =>
	( { registry }: EditWidgetsThunkArgs ) => {
		registry
			.dispatch( interfaceStore )
			.disableComplementaryArea( editWidgetsStoreName );
	};

/**
 * Action that handles moving blocks between widget areas
 *
 * @param clientIds    The clientId of the block to move, or the clientIds of
 *                     several blocks in the same widget area to move together.
 * @param widgetAreaId The id of the widget area to move the blocks to.
 */
export const moveBlockToWidgetArea =
	( clientIds: string | string[], widgetAreaId: string ) =>
	async ( { dispatch, select, registry }: EditWidgetsThunkArgs ) => {
		const blockClientIds = Array.isArray( clientIds )
			? clientIds
			: [ clientIds ];
		if ( ! blockClientIds.length ) {
			return;
		}

		const sourceRootClientId = registry
			.select( blockEditorStore )
			.getBlockRootClientId( blockClientIds[ 0 ] );

		// Search the top level blocks (widget areas) for the one with the matching
		// id attribute. Makes the assumption that all top-level blocks are widget
		// areas.
		const widgetAreas = registry.select( blockEditorStore ).getBlocks();
		const destinationWidgetAreaBlock = widgetAreas.find(
			( { attributes } ) => attributes.id === widgetAreaId
		);
		const destinationRootClientId = destinationWidgetAreaBlock!.clientId;

		// Get the index for moving to the end of the destination widget area.
		const destinationInnerBlocksClientIds = registry
			.select( blockEditorStore )
			.getBlockOrder( destinationRootClientId );
		const destinationIndex = destinationInnerBlocksClientIds.length;

		// Reveal the widget area, if it's not open.
		const isDestinationWidgetAreaOpen = select.getIsWidgetAreaOpen(
			destinationRootClientId
		);

		if ( ! isDestinationWidgetAreaOpen ) {
			dispatch.setIsWidgetAreaOpen( destinationRootClientId, true );
		}

		// Move the blocks.
		registry
			.dispatch( blockEditorStore )
			.moveBlocksToPosition(
				blockClientIds,
				sourceRootClientId,
				destinationRootClientId,
				destinationIndex
			);
	};

/**
 * Returns an action object used to signal that widget saving is unlocked.
 *
 * @param lockName The lock name.
 *
 * @example
 * ```js
 * import { store as widgetStore } from '@wordpress/edit-widgets';
 * import { useDispatch } from '@wordpress/data';
 *
 * const ExampleComponent = () => {
 * 	const { unlockWidgetSaving } = useDispatch( widgetStore );
 * 	return (
 * 		<Button onClick={ () => unlockWidgetSaving( 'lockName' ) }>
 * 			{ __( 'Unlock Widget Saving' ) }
 * 		</Button>
 * 	);
 * };
 * ```
 *
 * @return Action object
 */
export function unlockWidgetSaving( lockName: string ) {
	return {
		type: 'UNLOCK_WIDGET_SAVING',
		lockName,
	};
}

/**
 * Returns an action object used to signal that widget saving is locked.
 *
 * @param lockName The lock name.
 *
 * @example
 * ```js
 * import { store as widgetStore } from '@wordpress/edit-widgets';
 * import { useDispatch } from '@wordpress/data';
 *
 * const ExampleComponent = () => {
 * 	const { lockWidgetSaving } = useDispatch( widgetStore );
 * 	return (
 * 		<Button onClick={ () => lockWidgetSaving( 'lockName' ) }>
 * 			{ __( 'Lock Widget Saving' ) }
 * 		</Button>
 * 	);
 * };
 * ```
 *
 * @return Action object
 */
export function lockWidgetSaving( lockName: string ) {
	return {
		type: 'LOCK_WIDGET_SAVING',
		lockName,
	};
}
