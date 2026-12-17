import {
	useParams,
	useNavigate,
	useSearch,
	Link,
	useInvalidate,
} from '@wordpress/route';
import { useView, useViewConfig } from '@wordpress/views';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import { Page } from '@wordpress/admin-ui';
import type {
	View,
	Action,
	Field,
	SupportedLayouts,
} from '@wordpress/dataviews';
import { store as coreStore } from '@wordpress/core-data';
import {
	Button as WCButton,
	privateApis as componentsPrivateApis,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useMemo, useCallback, useState } from '@wordpress/element';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import { privateApis as patternPrivateApis } from '@wordpress/patterns';
import { __ } from '@wordpress/i18n';
import { unlock } from '@wordpress/routes-lock-unlock';
import { DEFAULT_VIEWS } from './view-utils';
import { previewField } from './fields/preview';
import { usePatternCategoryField } from './fields/category';
import usePatterns, { useAugmentPatternsWithPermissions } from './use-patterns';
import type { NormalizedPattern } from './use-patterns';
import ImportPatternButton from './import-pattern-button';
import { ManageDrawer } from './manage-drawer';
import { InsertButton } from './insert-button';
import { RailPreview } from './rail-preview';
import { AddModal } from './add-modal';
// Unlock WordPress private APIs
const { usePostActions, usePostFields } = unlock( editorPrivateApis );
const { Tabs: WCTabs } = unlock( componentsPrivateApis );
const { PATTERN_TYPES, CreatePatternModal } = unlock( patternPrivateApis );
/**
 * Style dependencies
 */
import './style.scss';

const PATTERN_POST_TYPE = 'wp_block';

function PatternList() {
	const { type = 'all' } = useParams( {
		from: '/patterns/list/$type',
	} );
	const { default_view: defaultView, default_layouts: defaultLayouts } =
		useViewConfig( {
			kind: 'postType',
			name: PATTERN_POST_TYPE,
		} );

	if ( ! defaultView ) {
		// The route loader resolves the view configuration before the stage
		// mounts, so this only guards against the store being reset.
		return null;
	}

	return (
		<PatternListView
			type={ type }
			defaultView={ defaultView }
			defaultLayouts={ defaultLayouts }
		/>
	);
}

function PatternListView( {
	type,
	defaultView,
	defaultLayouts,
}: {
	type: string;
	defaultView: View;
	defaultLayouts: SupportedLayouts | undefined;
} ) {
	const invalidate = useInvalidate();
	const navigate = useNavigate();
	const searchParams = useSearch( { from: '/patterns/list/$type' } );

	const postTypeObject = useSelect(
		( select ) => select( coreStore ).getPostType( PATTERN_POST_TYPE ),
		[]
	);

	const labels = postTypeObject?.labels;
	const canCreateRecord = useSelect(
		( select ) =>
			select( coreStore ).canUser( 'create', {
				kind: 'postType',
				name: PATTERN_POST_TYPE,
			} ),
		[]
	);

	const [ showPatternModal, setShowPatternModal ] = useState( false );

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
		name: PATTERN_POST_TYPE,
		slug: 'default-new',
		defaultView,
		defaultLayouts,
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

	// Extract filter values from view
	const categoryFilter = useMemo( () => {
		const filter = view.filters?.find( ( f ) => f.field === 'category' );
		// Default to PATTERN_DEFAULT_CATEGORY if no category filter is set
		return filter?.value || 'all-patterns';
	}, [ view.filters ] );

	const syncStatusFilter = useMemo( () => {
		const filter = view.filters?.find( ( f ) => f.field === 'sync-status' );
		return filter?.value;
	}, [ view.filters ] );

	// Determine which pattern type(s) to fetch based on current tab
	const patternType = useMemo( () => {
		if ( type === 'my-patterns' ) {
			return PATTERN_TYPES.user;
		} else if ( type === 'registered' ) {
			return PATTERN_TYPES.theme;
		}
		return null; // null means fetch all types
	}, [ type ] );

	// Use the usePatterns hook to fetch and filter patterns
	const { patterns, isResolving } = usePatterns(
		patternType,
		categoryFilter,
		{
			search: view.search,
			syncStatus: syncStatusFilter,
		}
	);

	// Augment patterns with permissions
	const patternsWithPermissions =
		useAugmentPatternsWithPermissions( patterns );

	// The canonical `wp_block` fields registered by the editor (title, sync
	// status, description...), plus the fields specific to this screen.
	const postTypeFields: Field< NormalizedPattern >[] = usePostFields( {
		postType: 'wp_block',
	} );
	const patternCategoryField = usePatternCategoryField();
	const fields = useMemo( (): Field< NormalizedPattern >[] => {
		return [
			previewField,
			...( postTypeFields || [] ).filter(
				// Registered patterns are never synced, so the sync status
				// is not relevant to the "Registered" tab.
				( field ) => type !== 'registered' || field.id !== 'sync-status'
			),
			patternCategoryField,
		];
	}, [ type, postTypeFields, patternCategoryField ] );

	// Apply client-side sorting and pagination, and the author filter. The
	// other filters are done server-side in usePatterns hook
	const { data: posts, paginationInfo } = useMemo( () => {
		const viewWithoutFilters = { ...view };
		delete viewWithoutFilters.search; // Search also done server-side
		viewWithoutFilters.filters = view.filters?.filter(
			( { field } ) => field === 'author'
		);
		return filterSortAndPaginate(
			patternsWithPermissions,
			viewWithoutFilters,
			fields
		);
	}, [ patternsWithPermissions, view, fields ] );

	const { totalItems, totalPages } = paginationInfo;

	// Helper function to clean up postIds from URL after deletion
	const cleanupDeletedPostIdsFromUrl = useCallback(
		( deletedItems: NormalizedPattern[] ) => {
			const deletedIds = deletedItems.map( ( item ) => item.id );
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

	const actions: Action< any >[] = usePostActions( {
		postType: PATTERN_POST_TYPE,
		context: 'list',
		onActionPerformed: ( actionId: string, items: NormalizedPattern[] ) => {
			// Clean up URL when delete actions are performed
			if (
				actionId === 'delete-post' ||
				actionId === 'move-to-trash' ||
				actionId === 'permanently-delete'
			) {
				cleanupDeletedPostIdsFromUrl( items );
			}
		},
	} );

	const handleTabChange = useCallback(
		( typeSlug: string ) => {
			navigate( {
				to: `/patterns/list/${ typeSlug }`,
			} );
		},
		[ navigate ]
	);

	if ( ! postTypeObject ) {
		return null;
	}

	const selection = searchParams.postIds ?? [];

	// Auto-select first pattern in list view if none selected
	if ( view.type === 'list' && selection.length === 0 && posts?.length > 0 ) {
		selection.push( posts[ 0 ].id );
	}

	// Until list view supports multi selection, only keep the first item.
	if ( view.type === 'list' ) {
		selection.splice( 1 );
	}

	return (
		<Page
			title={ __( 'Patterns' ) }
			headingLevel={ 2 }
			subTitle={ __(
				'Reusable design elements for your site. Create once, use everywhere.'
			) }
			className="pattern-page"
			actions={
				labels?.add_new_item &&
				canCreateRecord && (
					<>
						<ImportPatternButton />
						<WCButton
							variant="primary"
							onClick={ () => setShowPatternModal( true ) }
							size="compact"
						>
							{ labels.add_new_item }
						</WCButton>
					</>
				)
			}
			hasPadding={ false }
		>
			{ DEFAULT_VIEWS.length > 1 && (
				<div className="routes-pattern-list__tabs-wrapper">
					<WCTabs
						onSelect={ handleTabChange }
						selectedTabId={ type ?? 'all' }
					>
						<WCTabs.TabList>
							{ DEFAULT_VIEWS.map(
								( filter: { slug: string; label: string } ) => (
									<WCTabs.Tab
										tabId={ filter.slug }
										key={ filter.slug }
									>
										{ filter.label }
									</WCTabs.Tab>
								)
							) }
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
				isLoading={ isResolving }
				paginationInfo={ {
					totalItems,
					totalPages,
				} }
				defaultLayouts={ defaultLayouts }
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
				isItemClickable={ ( item ) =>
					item.type !== PATTERN_TYPES.theme
				}
				renderItemLink={ ( {
					item,
					...props
				}: {
					item: NormalizedPattern;
				} ) => (
					<Link
						to={ `/types/wp_block/edit/${ encodeURIComponent(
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
			{ showPatternModal && (
				<CreatePatternModal
					onClose={ () => setShowPatternModal( false ) }
					onSuccess={ ( {
						pattern,
					}: {
						pattern: NormalizedPattern;
					} ) => {
						setShowPatternModal( false );
						navigate( {
							to: `/types/wp_block/edit/${ encodeURIComponent(
								pattern.id
							) }`,
						} );
					} }
					content={ [] }
				/>
			) }
		</Page>
	);
}

/*
 * The rail's Patterns view reuses the management drawer, the Insert button,
 * the preview and the modal for adding a pattern, which travel with the
 * stage since a content module only exports its stage.
 */
export const stage = Object.assign( PatternList, {
	ManageDrawer,
	InsertButton,
	Preview: RailPreview,
	AddModal,
} );
