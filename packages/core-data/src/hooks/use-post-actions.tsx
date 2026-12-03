import { useDispatch } from '@wordpress/data';
import { useMemo, useEffect } from '@wordpress/element';
import { store as noticesStore } from '@wordpress/notices';
import { useEntityActions } from './use-entity-actions';
import type { EntityAction } from './use-entity-actions';

/**
 * Returns the actions of a post type, and shows a notice when they could not
 * be loaded.
 *
 * @param props                   The post type, and how to filter the actions.
 * @param props.postType          The post type.
 * @param props.onActionPerformed Called after an action is performed, with
 *                                its id and the items it was performed on.
 * @param props.context           The context to keep the actions of, such as
 *                                `list`. Actions without a context are kept.
 * @return The actions, empty until they load.
 */
export function usePostActions( {
	postType,
	onActionPerformed,
	context,
}: {
	postType: string;
	onActionPerformed?: ( actionId: string, items: any[] ) => void;
	context?: string;
} ): EntityAction[] {
	const { actions: defaultActions, error } = useEntityActions( {
		kind: 'postType',
		name: postType,
	} );

	// Without its actions, a screen has no way to act on its items, so the
	// notice stays until it is dismissed. Its id keeps a single notice per
	// post type, however many components show the actions.
	const { createErrorNotice } = useDispatch( noticesStore );
	useEffect( () => {
		if ( error ) {
			createErrorNotice( error.message, {
				type: 'snackbar',
				id: `editor-actions-${ postType }`,
				explicitDismiss: true,
			} );
		}
	}, [ createErrorNotice, error, postType ] );

	return useMemo( () => {
		let actions = [ ...defaultActions ];

		// Ensure "Move to trash" is always the last action.
		actions = actions.sort( ( a, b ) =>
			b.id === 'move-to-trash' ? -1 : 0
		);

		// Filter actions based on provided context. If not provided
		// all actions are returned. We'll have a single entry for getting the actions
		// and the consumer should provide the context to filter the actions, if needed.
		// Actions should also provide the `context` they support, if it's specific, to
		// compare with the provided context to get all the actions.
		// Right now the only supported context is `list`.
		actions = actions.filter( ( action ) => {
			if ( ! action.context ) {
				return true;
			}
			return action.context === context;
		} );

		if ( onActionPerformed ) {
			for ( let i = 0; i < actions.length; ++i ) {
				if ( actions[ i ].callback ) {
					const existingCallback = actions[ i ].callback;
					actions[ i ] = {
						...actions[ i ],
						callback: ( items: any[], argsObject: any ) => {
							existingCallback( items, {
								...argsObject,
								onActionPerformed: ( _items: any[] ) => {
									if ( argsObject?.onActionPerformed ) {
										argsObject.onActionPerformed( _items );
									}
									onActionPerformed(
										actions[ i ].id,
										_items
									);
								},
							} );
						},
					};
				}
				if ( actions[ i ].RenderModal ) {
					const ExistingRenderModal = actions[ i ].RenderModal;
					actions[ i ] = {
						...actions[ i ],
						RenderModal: ( props: any ) => {
							return (
								<ExistingRenderModal
									{ ...props }
									onActionPerformed={ ( _items: any[] ) => {
										if ( props.onActionPerformed ) {
											props.onActionPerformed( _items );
										}
										onActionPerformed(
											actions[ i ].id,
											_items
										);
									} }
								/>
							);
						},
					};
				}
			}
		}

		return actions;
	}, [ context, defaultActions, onActionPerformed ] );
}
