import {
	useParams,
	useNavigate,
	useSearch,
	Link,
	useInvalidate,
} from '@wordpress/route';
import { useView, useViewConfig } from '@wordpress/views';
import { DataViews } from '@wordpress/dataviews';
import { Page } from '@wordpress/admin-ui';
import type {
	View,
	Action,
	SupportedLayouts,
	Form,
} from '@wordpress/dataviews';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import {
	Button as WCButton,
	privateApis as componentsPrivateApis,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useCallback, useEffect, useMemo } from '@wordpress/element';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import { __ } from '@wordpress/i18n';
import { drawerRight } from '@wordpress/icons';
import type { Post } from '@wordpress/core-data';
import { unlock } from '@wordpress/routes-lock-unlock';
import {
	getActiveViewOverrides,
	viewToQuery,
	type ViewListEntry,
	type ViewOverrides,
} from './view-utils';
import { ViewTabCount } from './view-tab-count';
import { QuickEditModal } from './quick-edit-modal';
import { ManageDrawer } from './manage-drawer';
// Unlock WordPress private APIs
const { useEntityRecordsWithPermissions } = unlock( coreDataPrivateApis );
const { usePostActions, usePostFields } = unlock( editorPrivateApis );
const { Tabs: WCTabs } = unlock( componentsPrivateApis );
/**
 * Style dependencies
 */
import './style.scss';

const LAYOUT_LIST = 'list';

function getItemId( item: Post ) {
	return item.id.toString();
}

function getItemLevel( item: Post ) {
	return ( item as { level?: number } ).level ?? 0;
}

function PostList() {
	const { type: postType, slug = 'all' } = useParams( {
		from: '/types/$type/list/$slug',
	} );
	const {
		default_view: defaultView,
		default_layouts: defaultLayouts,
		view_list: viewList,
		form: quickEditForm,
	} = useViewConfig( {
		kind: 'postType',
		name: postType,
	} );
	const activeViewOverrides = useMemo(
		() => getActiveViewOverrides( viewList, slug ),
		[ viewList, slug ]
	);

	if ( ! defaultView ) {
		// The route canvas resolves the view configuration before the stage
		// mounts, so this only guards against the store being reset.
		return null;
	}

	return (
		<PostListView
			postType={ postType }
			slug={ slug }
			defaultView={ defaultView }
			defaultLayouts={ defaultLayouts }
			viewList={ viewList }
			activeViewOverrides={ activeViewOverrides }
			quickEditForm={ quickEditForm }
		/>
	);
}

function PostListView( {
	postType,
	slug,
	defaultView,
	defaultLayouts,
	viewList,
	activeViewOverrides,
	quickEditForm,
}: {
	postType: string;
	slug: string;
	defaultView: View;
	defaultLayouts: SupportedLayouts | undefined;
	viewList: ViewListEntry[] | undefined;
	activeViewOverrides: ViewOverrides;
	quickEditForm: Form | undefined;
} ) {
	const invalidate = useInvalidate();
	const navigate = useNavigate();
	const { invalidateResolution } = useDispatch( coreStore );
	const searchParams = useSearch( { from: '/types/$type/list/$slug' } );
	const postTypeObject = useSelect(
		( select ) => select( coreStore ).getPostType( postType ),
		[ postType ]
	);

	const labels = postTypeObject?.labels;
	const canCreateRecord = useSelect(
		( select ) =>
			select( coreStore ).canUser( 'create', {
				kind: 'postType',
				name: postType,
			} ),
		[ postType ]
	);

	// Callback to handle URL query parameter changes
	const handleQueryParamsChange = useCallback(
		( params: { page?: number; search?: string } ) => {
			navigate( {
				search: {
					...searchParams,
					...params,
				},
			} );
		},
		[ searchParams, navigate ]
	);

	// Use the new view persistence hook
	const { view, isModified, updateView, resetToDefault } = useView( {
		kind: 'postType',
		name: postType,
		slug: 'default-new',
		defaultView,
		defaultLayouts,
		activeViewOverrides,
		queryParams: searchParams,
		onChangeQueryParams: handleQueryParamsChange,
	} );

	const onReset = () => {
		resetToDefault();
		invalidate();
	};
	const onChangeView = ( newView: View ) => {
		updateView( newView );
		if ( newView.type !== view.type ) {
			// The rendered surfaces depend on the view type,
			// so we need to retrigger the router loader when switching the view type.
			// try switching from list to table and vice versa.
			invalidate();
		}
	};

	const hasTaxonomies = !! postTypeObject?.taxonomies?.length;
	const taxonomies = useSelect(
		( select ) =>
			hasTaxonomies
				? select( coreStore ).getTaxonomies( {
						type: postType,
					} )
				: undefined,
		[ hasTaxonomies, postType ]
	);
	const postTypeQuery = useMemo(
		() => viewToQuery( view, postType, taxonomies ?? [] ),
		[ view, postType, taxonomies ]
	);
	const {
		records: posts,
		totalItems,
		totalPages,
		isResolving,
		hasResolved,
	} = useEntityRecordsWithPermissions( 'postType', postType, postTypeQuery );

	const allFields = usePostFields( {
		postType,
	} );

	// Hide status column except in 'All' tab, and disable status filtering
	const fields = useMemo( () => {
		return allFields
			.filter( ( field: { id: string } ) => {
				// Hide status column in specific status tabs
				if ( field.id === 'status' && slug !== 'all' ) {
					return false;
				}
				return true;
			} )
			.map( ( field: { id: string; filterBy?: any } ) => {
				// Disable status field filtering since we use tabs
				if ( field.id === 'status' ) {
					return { ...field, filterBy: false };
				}
				return field;
			} );
	}, [ allFields, slug ] );

	// Helper function to clean up postIds from URL after deletion
	const cleanupDeletedPostIdsFromUrl = useCallback(
		( deletedItems: Post[] ) => {
			const deletedIds = deletedItems.map( ( item: Post ) =>
				item.id.toString()
			);
			const currentPostIds = searchParams.postIds || [];
			const remainingPostIds = currentPostIds.filter(
				( id: string ) => ! deletedIds.includes( id )
			);

			if ( remainingPostIds.length !== currentPostIds.length ) {
				navigate( {
					search: {
						...searchParams,
						postIds:
							remainingPostIds.length > 0
								? remainingPostIds
								: undefined,
					},
				} );
			} else {
				// If no change in the url, the first item might have changed.
				invalidate();
			}
		},
		[ invalidate, searchParams, navigate ]
	);

	// The tab counts come with the view config, which is cached per post type.
	// Fetching it again after a change updates the counts only: the user's
	// view lives in preferences, which this does not touch.
	const refreshViewCounts = useCallback( () => {
		// @ts-expect-error `getViewConfig` is private, so it is missing from the
		// selector names `invalidateResolution` accepts.
		invalidateResolution( 'getViewConfig', [ 'postType', postType ] );
	}, [ invalidateResolution, postType ] );

	// Leaving the list, such as to publish a draft in the editor, can change
	// the totals without any action here to report it. Marking the counts stale
	// on the way out makes the route loader fetch them again on the way back.
	useEffect( () => refreshViewCounts, [ refreshViewCounts ] );

	const postTypeActions: Action< Post >[] = usePostActions( {
		postType,
		context: 'list',
		onActionPerformed: ( actionId: string, items: Post[] ) => {
			// Any action may change the totals, including a plugin's, so
			// refresh after each one rather than tracking which do.
			refreshViewCounts();
			// Clean up URL when delete actions are performed
			if (
				actionId === 'move-to-trash' ||
				actionId === 'permanently-delete'
			) {
				cleanupDeletedPostIdsFromUrl( items );
			}
		},
	} );

	const quickEditAction = useMemo(
		() => ( {
			id: 'quick-edit',
			label: ( items: Post[] ) =>
				items.length > 1 ? __( 'Bulk edit' ) : __( 'Quick edit' ),
			icon: drawerRight,
			isPrimary: true,
			supportsBulk: true,
			isEligible( post: Post ) {
				// PostStatus only includes assignable statuses. 'trash' is managed
				// internally by WordPress, but the REST API can still return it.
				if ( ( post.status as string ) === 'trash' ) {
					return false;
				}
				return post.type === 'page';
			},
			callback( items: Post[] ) {
				navigate( {
					search: {
						...searchParams,
						quickEdit: true,
						postIds: items.map( ( item ) => item.id.toString() ),
					},
				} );
			},
		} ),
		[ navigate, searchParams ]
	);

	const actions = useMemo( () => {
		const _actions = [ ...postTypeActions ];
		if ( view.type !== LAYOUT_LIST ) {
			_actions.unshift( quickEditAction );
		}
		return _actions;
	}, [ quickEditAction, postTypeActions, view.type ] );

	const handleTabChange = useCallback(
		( status: string ) => {
			navigate( {
				to: `/types/${ postType }/list/${ status }`,
			} );
		},
		[ navigate, postType ]
	);

	if ( ! postTypeObject ) {
		return null;
	}

	const selection = searchParams.postIds ?? [];

	// Auto-select first post in list view if none selected
	if ( view.type === 'list' && selection.length === 0 && posts?.length > 0 ) {
		selection.push( posts[ 0 ].id.toString() );
	}

	// Until list view supports multi selection, only keep the first item.
	if ( view.type === 'list' ) {
		selection.splice( 1 );
	}

	const closeQuickEditModal = () => {
		navigate( {
			search: {
				...searchParams,
				quickEdit: undefined,
			},
		} );
	};

	return (
		<Page
			title={ postTypeObject.labels?.name }
			headingLevel={ 2 }
			subTitle={ postTypeObject.labels?.description }
			className={ `${ postTypeObject.name.toLowerCase() }-page` }
			actions={
				labels?.add_new_item &&
				canCreateRecord &&
				postType !== 'attachment' && (
					<WCButton
						variant="primary"
						onClick={ () => {
							navigate( {
								to: `/types/${ postType }/new`,
							} );
						} }
						size="compact"
					>
						{ labels.add_new_item }
					</WCButton>
				)
			}
			hasPadding={ false }
		>
			{ viewList && viewList.length > 1 && (
				<div className="routes-post-list__tabs-wrapper">
					<WCTabs onSelect={ handleTabChange } selectedTabId={ slug }>
						<WCTabs.TabList>
							{ viewList.map( ( entry ) => (
								<WCTabs.Tab
									tabId={ entry.slug }
									key={ entry.slug }
								>
									{ entry.title }
									<ViewTabCount count={ entry.count } />
								</WCTabs.Tab>
							) ) }
						</WCTabs.TabList>
					</WCTabs>
				</div>
			) }
			<DataViews
				data={ posts }
				fields={ fields }
				view={ view }
				onChangeView={ onChangeView }
				actions={ actions }
				isLoading={ isResolving || ! hasResolved }
				paginationInfo={ {
					totalItems,
					totalPages,
				} }
				defaultLayouts={ defaultLayouts }
				getItemId={ getItemId }
				getItemLevel={ getItemLevel }
				selection={ selection }
				onReset={ isModified ? onReset : false }
				onChangeSelection={ ( items: string[] ) => {
					navigate( {
						search: {
							...searchParams,
							postIds: items.length > 0 ? items : undefined,
							edit:
								items.length === 0
									? undefined
									: searchParams.edit,
						},
					} );
				} }
				isItemClickable={ ( item: Post ) =>
					// Restoring comes before editing, so a trashed post's title
					// does not link to the editor. Cast because the assignable
					// statuses `status` is typed as exclude 'trash'.
					( item.status as string ) !== 'trash'
				}
				renderItemLink={ ( { item, ...props }: { item: Post } ) => (
					<Link
						to={ `/types/${ postType }/edit/${ encodeURIComponent(
							item.id
						) }` }
						{ ...props }
						onClick={ ( event ) => {
							// Temporary fix to prevent triggering
							// onChangeSelection, which would override the URL.
							event.stopPropagation();
						} }
					/>
				) }
			/>
			{ searchParams.quickEdit &&
				! isResolving &&
				selection.length > 0 &&
				view.type !== LAYOUT_LIST && (
					<QuickEditModal
						postType={ postType }
						postId={ selection }
						closeModal={ closeQuickEditModal }
						onSave={ refreshViewCounts }
						quickEditForm={ quickEditForm }
					/>
				) }
		</Page>
	);
}

/*
 * The route's content module only re-exports `stage`, so the management
 * drawer travels with it, for the site editor's Pages view to load on demand.
 */
export const stage = Object.assign( PostList, { ManageDrawer } );
