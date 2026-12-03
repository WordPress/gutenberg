import { useView, useViewConfig } from '@wordpress/views';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import type {
	View,
	Action,
	Field,
	SupportedLayouts,
} from '@wordpress/dataviews';
import { store as coreStore } from '@wordpress/core-data';
import { Popover as WCPopover } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { createPortal, useMemo, useState } from '@wordpress/element';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import { privateApis as patternPrivateApis } from '@wordpress/patterns';
import { __ } from '@wordpress/i18n';
import {
	// The management drawer is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Drawer,
	Tabs,
} from '@wordpress/ui';
import { unlock } from '@wordpress/routes-lock-unlock';
import { DEFAULT_VIEWS } from './view-utils';
import { previewField } from './fields/preview';
import { usePatternCategoryField } from './fields/category';
import usePatterns, { useAugmentPatternsWithPermissions } from './use-patterns';
import type { NormalizedPattern } from './use-patterns';

const { usePostActions, usePostFields } = unlock( editorPrivateApis );
const { PATTERN_TYPES } = unlock( patternPrivateApis );

const PATTERN_POST_TYPE = 'wp_block';

interface ManageDrawerProps {
	/**
	 * Whether the drawer is open.
	 */
	open: boolean;
	/**
	 * Called when the drawer asks to open or close.
	 */
	onOpenChange: ( open: boolean ) => void;
}

/**
 * The patterns list, for acting on many patterns at once, in a drawer at the
 * start of the page. It works like the list route, but keeps its state to
 * itself rather than in the URL, which belongs to whatever the editor shows.
 *
 * Titles don't link anywhere: patterns open from the rail's list.
 *
 * @param props              Component props.
 * @param props.open         Whether the drawer is open.
 * @param props.onOpenChange Called when the drawer asks to open or close.
 */
export function ManageDrawer( { open, onOpenChange }: ManageDrawerProps ) {
	const { default_view: defaultView } = useViewConfig( {
		kind: 'postType',
		name: PATTERN_POST_TYPE,
	} ) as { default_view: View | undefined };
	const [ popupElement, setPopupElement ] = useState< HTMLElement | null >(
		null
	);

	return (
		<Drawer.Root
			open={ open }
			onOpenChange={ onOpenChange }
			swipeDirection="left"
		>
			<Drawer.Popup
				ref={ setPopupElement }
				size="stretch"
				className="routes-pattern-list__manage-drawer"
			>
				<Drawer.Header>
					<Drawer.Title>{ __( 'Patterns' ) }</Drawer.Title>
					<Drawer.CloseIconButton />
				</Drawer.Header>
				{ defaultView && <ManageList defaultView={ defaultView } /> }
				{ popupElement &&
					// Keep `@wordpress/components` popovers inside the drawer,
					// so they stack above it.
					createPortal( <WCPopover.Slot />, popupElement ) }
			</Drawer.Popup>
		</Drawer.Root>
	);
}

function ManageList( { defaultView }: { defaultView: View } ) {
	const { default_layouts: defaultLayouts } = useViewConfig( {
		kind: 'postType',
		name: PATTERN_POST_TYPE,
	} ) as { default_layouts: SupportedLayouts | undefined };
	const postTypeObject = useSelect(
		( select ) => select( coreStore ).getPostType( PATTERN_POST_TYPE ),
		[]
	);

	const [ type, setType ] = useState( 'all' );
	const [ queryParams, setQueryParams ] = useState< {
		page?: number;
		search?: string;
	} >( {} );
	const [ selection, setSelection ] = useState< string[] >( [] );

	/*
	 * Table only: the drawer is for acting on many items at once, and the
	 * list layout's preview needs the canvas the drawer covers. A layout
	 * saved for the list route can't apply here, and the drawer saves its
	 * own view, apart from the route's.
	 */
	const tableLayouts = useMemo(
		() => ( { table: defaultLayouts?.table ?? true } ),
		[ defaultLayouts ]
	);
	/*
	 * Previews hidden at first: the drawer is for acting on many items, and
	 * a preview per row is slow to draw. The view options can show them.
	 */
	const tableView = useMemo(
		() => ( { ...defaultView, type: 'table', showMedia: false } ) as View,
		[ defaultView ]
	);
	const { view, isModified, updateView, resetToDefault } = useView( {
		kind: 'postType',
		name: PATTERN_POST_TYPE,
		slug: 'manage',
		defaultView: tableView,
		defaultLayouts: tableLayouts,
		queryParams,
		onChangeQueryParams: ( params: { page?: number; search?: string } ) =>
			setQueryParams( ( current ) => ( { ...current, ...params } ) ),
	} );

	// As on the list route: the category and sync status filters, and the
	// search, are applied as the patterns are fetched.
	const categoryFilter = useMemo(
		() =>
			view.filters?.find( ( f ) => f.field === 'category' )?.value ||
			'all-patterns',
		[ view.filters ]
	);
	const syncStatusFilter = useMemo(
		() => view.filters?.find( ( f ) => f.field === 'sync-status' )?.value,
		[ view.filters ]
	);
	let patternType = null;
	if ( type === 'my-patterns' ) {
		patternType = PATTERN_TYPES.user;
	} else if ( type === 'registered' ) {
		patternType = PATTERN_TYPES.theme;
	}
	const { patterns, isResolving } = usePatterns(
		patternType,
		categoryFilter,
		{ search: view.search, syncStatus: syncStatusFilter }
	);
	const patternsWithPermissions =
		useAugmentPatternsWithPermissions( patterns );

	const postTypeFields: Field< NormalizedPattern >[] = usePostFields( {
		postType: PATTERN_POST_TYPE,
	} );
	const patternCategoryField = usePatternCategoryField();
	const fields = useMemo(
		(): Field< NormalizedPattern >[] => [
			previewField,
			...( postTypeFields || [] ).filter(
				// Registered patterns are never synced.
				( field ) => type !== 'registered' || field.id !== 'sync-status'
			),
			patternCategoryField,
		],
		[ type, postTypeFields, patternCategoryField ]
	);

	// Sorting, pagination and the author filter happen here.
	const { data, paginationInfo } = useMemo( () => {
		const viewWithoutFilters = { ...view };
		delete viewWithoutFilters.search;
		viewWithoutFilters.filters = view.filters?.filter(
			( { field } ) => field === 'author'
		);
		return filterSortAndPaginate(
			patternsWithPermissions,
			viewWithoutFilters,
			fields
		);
	}, [ patternsWithPermissions, view, fields ] );

	const actions: Action< NormalizedPattern >[] = usePostActions( {
		postType: PATTERN_POST_TYPE,
		context: 'list',
		onActionPerformed: ( actionId: string, items: NormalizedPattern[] ) => {
			if (
				actionId === 'move-to-trash' ||
				actionId === 'permanently-delete'
			) {
				const gone = items.map( ( item ) => item.id );
				setSelection( ( current ) =>
					current.filter( ( id ) => ! gone.includes( id ) )
				);
			}
		},
	} );

	if ( ! postTypeObject ) {
		return null;
	}

	return (
		<Drawer.Content className="routes-pattern-list__manage-content">
			<div className="routes-pattern-list__manage-toolbar">
				<Tabs.Root
					value={ type }
					onValueChange={ ( value ) => {
						setType( String( value ) );
						setSelection( [] );
					} }
				>
					<Tabs.List variant="minimal">
						{ DEFAULT_VIEWS.map( ( entry ) => (
							<Tabs.Tab key={ entry.slug } value={ entry.slug }>
								{ entry.label }
							</Tabs.Tab>
						) ) }
					</Tabs.List>
				</Tabs.Root>
			</div>
			<DataViews
				data={ data }
				fields={ fields }
				view={ view }
				onChangeView={ updateView }
				actions={ actions }
				isLoading={ isResolving }
				paginationInfo={ paginationInfo }
				defaultLayouts={ tableLayouts }
				selection={ selection }
				onChangeSelection={ setSelection }
				onReset={ isModified ? resetToDefault : false }
				// Patterns open from the rail's list, so titles aren't links.
				isItemClickable={ () => false }
			/>
		</Drawer.Content>
	);
}
