import { useView, useViewConfig } from '@wordpress/views';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import type { View, Action, SupportedLayouts } from '@wordpress/dataviews';
import {
	store as coreStore,
	privateApis as coreDataPrivateApis,
} from '@wordpress/core-data';
import type { WpTemplatePart } from '@wordpress/core-data';
import { Popover as WCPopover } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { createPortal, useMemo, useState } from '@wordpress/element';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import { __ } from '@wordpress/i18n';
import {
	// The management drawer is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Drawer,
	Tabs,
} from '@wordpress/ui';
import { unlock } from '@wordpress/routes-lock-unlock';
import {
	getAreaFromViewOverrides,
	viewToQuery,
	type ViewListEntry,
} from './view-utils';
import { previewField } from './fields/preview';

const { useEntityRecordsWithPermissions } = unlock( coreDataPrivateApis );
const { usePostActions, usePostFields } = unlock( editorPrivateApis );

const TEMPLATE_PART_POST_TYPE = 'wp_template_part';
const EMPTY_ARRAY: WpTemplatePart[] = [];

const getItemId = ( item: WpTemplatePart ) => item.id.toString();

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
 * The template parts list, for acting on many template parts at once, in a
 * drawer at the start of the page. It works like the list route, but keeps
 * its state to itself rather than in the URL, which belongs to whatever the
 * editor shows.
 *
 * Titles don't link anywhere: template parts open from the rail's list.
 *
 * @param props              Component props.
 * @param props.open         Whether the drawer is open.
 * @param props.onOpenChange Called when the drawer asks to open or close.
 */
export function ManageDrawer( { open, onOpenChange }: ManageDrawerProps ) {
	const { default_view: defaultView } = useViewConfig( {
		kind: 'postType',
		name: TEMPLATE_PART_POST_TYPE,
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
				className="routes-template-part-list__manage-drawer"
			>
				<Drawer.Header>
					<Drawer.Title>{ __( 'Template parts' ) }</Drawer.Title>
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
	const { default_layouts: defaultLayouts, view_list: viewList } =
		useViewConfig( {
			kind: 'postType',
			name: TEMPLATE_PART_POST_TYPE,
		} ) as {
			default_layouts: SupportedLayouts | undefined;
			view_list: ViewListEntry[] | undefined;
		};
	const postTypeObject = useSelect(
		( select ) =>
			select( coreStore ).getPostType( TEMPLATE_PART_POST_TYPE ),
		[]
	);

	const [ slug, setSlug ] = useState( 'all' );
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
	const activeViewOverrides = useMemo( () => {
		const { type, ...overrides } =
			viewList?.find( ( entry ) => entry.slug === slug )?.view ?? {};
		return overrides;
	}, [ viewList, slug ] );
	// The area the active tab is locked to, if any.
	const area = useMemo(
		() => getAreaFromViewOverrides( activeViewOverrides ),
		[ activeViewOverrides ]
	);
	const { view, isModified, updateView, resetToDefault } = useView( {
		kind: 'postType',
		name: TEMPLATE_PART_POST_TYPE,
		slug: 'manage',
		defaultView: tableView,
		defaultLayouts: tableLayouts,
		activeViewOverrides,
		queryParams,
		onChangeQueryParams: ( params: { page?: number; search?: string } ) =>
			setQueryParams( ( current ) => ( { ...current, ...params } ) ),
	} );

	const postTypeQuery = useMemo( () => viewToQuery( view ), [ view ] );
	const { records, isResolving } = useEntityRecordsWithPermissions(
		'postType',
		TEMPLATE_PART_POST_TYPE,
		postTypeQuery
	);

	const allFields = usePostFields( { postType: TEMPLATE_PART_POST_TYPE } );
	// As on the list route: the area column only on the "All" tab, no
	// status, and areas chosen by tab rather than filter.
	const fields = useMemo(
		() =>
			[ previewField ].concat(
				allFields
					.filter(
						( field: { id: string } ) =>
							! ( field.id === 'area' && area ) &&
							field.id !== 'status'
					)
					.map( ( field: { id: string } ) =>
						field.id === 'area'
							? { ...field, filterBy: false }
							: field
					)
			),
		[ allFields, area ]
	);
	const { data, paginationInfo } = useMemo(
		() =>
			filterSortAndPaginate(
				( records ?? EMPTY_ARRAY ) as WpTemplatePart[],
				view,
				fields
			),
		[ records, view, fields ]
	);

	const actions: Action< WpTemplatePart >[] = usePostActions( {
		postType: TEMPLATE_PART_POST_TYPE,
		context: 'list',
		onActionPerformed: ( actionId: string, items: WpTemplatePart[] ) => {
			if (
				actionId === 'move-to-trash' ||
				actionId === 'permanently-delete'
			) {
				const gone = items.map( getItemId );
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
		<Drawer.Content className="routes-template-part-list__manage-content">
			{ viewList && viewList.length > 1 && (
				<div className="routes-template-part-list__manage-toolbar">
					<Tabs.Root
						value={ slug }
						onValueChange={ ( value ) => {
							setSlug( String( value ) );
							setSelection( [] );
						} }
					>
						<Tabs.List variant="minimal">
							{ viewList.map( ( entry ) => (
								<Tabs.Tab
									key={ entry.slug }
									value={ entry.slug }
								>
									{ entry.title }
								</Tabs.Tab>
							) ) }
						</Tabs.List>
					</Tabs.Root>
				</div>
			) }
			<DataViews
				data={ data }
				fields={ fields }
				view={ view }
				onChangeView={ updateView }
				actions={ actions }
				isLoading={ isResolving }
				paginationInfo={ paginationInfo }
				defaultLayouts={ tableLayouts }
				getItemId={ getItemId }
				selection={ selection }
				onChangeSelection={ setSelection }
				onReset={ isModified ? resetToDefault : false }
				// Template parts open from the rail's list, so titles aren't
				// links.
				isItemClickable={ () => false }
			/>
		</Drawer.Content>
	);
}
