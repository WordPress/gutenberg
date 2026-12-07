import { __ } from '@wordpress/i18n';
import { pencil, drawerRight } from '@wordpress/icons';
import { useMemo } from '@wordpress/element';
import { privateApis as routerPrivateApis } from '@wordpress/router';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import { addQueryArgs } from '@wordpress/url';
import type { Action } from '@wordpress/dataviews';
import { PATTERN_TYPES } from '../../utils/constants';
import { unlock } from '../../lock-unlock';
import type {
	PostActionItem,
	RevisionableItem,
	SiteEditorPostActionsOptions,
} from './types';

const { useLocation, useHistory } = unlock( routerPrivateApis );
const { usePostActions } = unlock( editorPrivateApis );

export const useEditPostAction = () => {
	const history = useHistory();
	return useMemo(
		() => ( {
			id: 'edit-post',
			label: __( 'Edit' ),
			icon: pencil,
			isEligible( post: PostActionItem ) {
				if ( post.status === 'trash' ) {
					return false;
				}
				// It's eligible for all post types except theme patterns.
				return post.type !== PATTERN_TYPES.theme;
			},
			callback( items: PostActionItem[] ) {
				const post = items[ 0 ];
				history.navigate( `/${ post.type }/${ post.id }?canvas=edit` );
			},
		} ),
		[ history ]
	);
};

/**
 * Returns the actions registered for a post type, with the site editor specific
 * overrides applied.
 *
 * @param options The options passed to `usePostActions`.
 * @return The actions.
 */
export const useSiteEditorPostActions = < Item = any >(
	options: SiteEditorPostActionsOptions< Item >
): Action< Item >[] => {
	const postTypeActions: Action< Item >[] = usePostActions( options );
	const history = useHistory();
	return useMemo(
		() =>
			postTypeActions.map( ( action ) =>
				action.id === 'view-post-revisions'
					? {
							...action,
							callback( items: Item[] ) {
								const post = items[ 0 ] as RevisionableItem;
								history.navigate(
									addQueryArgs(
										`/${ post.type }/${ post.id }`,
										{
											canvas: 'edit',
											revision:
												post._links?.[
													'predecessor-version'
												]?.[ 0 ]?.id,
										}
									)
								);
							},
						}
					: action
			),
		[ postTypeActions, history ]
	);
};

export const useQuickEditPostAction = () => {
	const history = useHistory();
	const { path, query } = useLocation();
	return useMemo(
		() => ( {
			id: 'quick-edit',
			label: ( items: PostActionItem[] ) =>
				items.length > 1 ? __( 'Bulk edit' ) : __( 'Quick edit' ),
			icon: drawerRight,
			isPrimary: true,
			supportsBulk: true,
			isEligible( post: PostActionItem ) {
				if ( post.status === 'trash' ) {
					return false;
				}

				return post.type === 'page';
			},
			callback( items: PostActionItem[] ) {
				history.navigate(
					addQueryArgs( path, {
						...query,
						quickEdit: true,
						postId: items.map( ( item ) => item.id ).join( ',' ),
					} )
				);
			},
		} ),
		[ history, path, query ]
	);
};
