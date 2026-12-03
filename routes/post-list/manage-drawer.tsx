import { useView, useViewConfig } from '@wordpress/views';
import { DataViews } from '@wordpress/dataviews';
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
import type { Post } from '@wordpress/core-data';
import { Popover as WCPopover } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	createPortal,
	useCallback,
	useMemo,
	useState,
} from '@wordpress/element';
import { privateApis as editorPrivateApis } from '@wordpress/editor';
import { __ } from '@wordpress/i18n';
import { drawerRight } from '@wordpress/icons';
import {
	// The management drawer is built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Button,
	// eslint-disable-next-line @wordpress/use-recommended-components
	Drawer,
	Tabs,
} from '@wordpress/ui';
import { unlock } from '@wordpress/routes-lock-unlock';
import {
	getActiveViewOverrides,
	viewToQuery,
	type ViewListEntry,
} from './view-utils';
import { ViewTabCount } from './view-tab-count';
import { QuickEditDialog } from './quick-edit-dialog';

const { useEntityRecordsWithPermissions } = unlock( coreDataPrivateApis );
const { usePostActions, usePostFields } = unlock( editorPrivateApis );

const getItemId = ( item: Post ) => item.id.toString();
const getItemLevel = ( item: Post ) =>
	( item as { level?: number } ).level ?? 0;

interface ManageDrawerProps {
	/**
	 * The post type to manage.
	 */
	postType: string;
	/**
	 * Whether the drawer is open.
	 */
	open: boolean;
	/**
	 * Called when the drawer asks to open or close.
	 */
	onOpenChange: ( open: boolean ) => void;
	/**
	 * Starts a new post, when the post type allows it. The drawer closes first.
	 */
	onAddItem?: () => void;
}

/**
 * The post type's list, for acting on many posts at once, in a drawer at the
 * start of the page. It works like the list route, but keeps its state to
 * itself rather than in the URL, which belongs to whatever the editor shows.
 *
 * Titles don't link anywhere: posts open from the rail's lists. Quick edit
 * opens in a dialog over the drawer.
 *
 * @param props Component props.
 */
export function ManageDrawer( props: ManageDrawerProps ) {
	const { postType, open, onOpenChange } = props;
	const { default_view: defaultView, form: quickEditForm } = useViewConfig( {
		kind: 'postType',
		name: postType,
	} ) as { default_view: View | undefined; form: Form | undefined };
	const { invalidateResolution } = useDispatch( coreStore );
	const labels = useSelect(
		( select ) => select( coreStore ).getPostType( postType )?.labels,
		[ postType ]
	);
	const [ popupElement, setPopupElement ] = useState< HTMLElement | null >(
		null
	);
	const [ quickEditIds, setQuickEditIds ] = useState< string[] | null >(
		null
	);

	// The tab counts come with the view config. Fetching it again after a
	// change updates the counts only.
	const refreshViewCounts = useCallback( () => {
		// @ts-expect-error `getViewConfig` is private, so it is missing from the
		// selector names `invalidateResolution` accepts.
		invalidateResolution( 'getViewConfig', [ 'postType', postType ] );
	}, [ invalidateResolution, postType ] );

	return (
		<>
			<Drawer.Root
				open={ open }
				onOpenChange={ onOpenChange }
				swipeDirection="left"
			>
				<Drawer.Popup
					ref={ setPopupElement }
					size="stretch"
					className="routes-post-list__manage-drawer"
				>
					<Drawer.Header>
						<Drawer.Title>{ labels?.name }</Drawer.Title>
						<Drawer.CloseIconButton />
					</Drawer.Header>
					{ defaultView && (
						<ManageList
							{ ...props }
							defaultView={ defaultView }
							onQuickEdit={ setQuickEditIds }
							refreshViewCounts={ refreshViewCounts }
						/>
					) }
					{ popupElement &&
						// Keep `@wordpress/components` popovers inside the drawer,
						// so they stack above it.
						createPortal( <WCPopover.Slot />, popupElement ) }
				</Drawer.Popup>
			</Drawer.Root>
			{ /*
		   A sibling of the drawer rather than inside it: Base UI gives a
		   dialog nested in another no backdrop of its own, and quick edit's
		   has to cover the drawer as well as the editor.
		 */ }
			{ quickEditIds && (
				<QuickEditDialog
					postType={ postType }
					postId={ quickEditIds }
					closeModal={ () => setQuickEditIds( null ) }
					onSave={ refreshViewCounts }
					quickEditForm={ quickEditForm }
				/>
			) }
		</>
	);
}

function ManageList( {
	postType,
	defaultView,
	onOpenChange,
	onAddItem,
	onQuickEdit,
	refreshViewCounts,
}: ManageDrawerProps & {
	defaultView: View;
	onQuickEdit: ( ids: string[] ) => void;
	refreshViewCounts: () => void;
} ) {
	const { default_layouts: defaultLayouts, view_list: viewList } =
		useViewConfig( { kind: 'postType', name: postType } ) as {
			default_layouts: SupportedLayouts | undefined;
			view_list: ViewListEntry[] | undefined;
		};
	const { postTypeObject, canCreate } = useSelect(
		( select ) => ( {
			postTypeObject: select( coreStore ).getPostType( postType ),
			canCreate: select( coreStore ).canUser( 'create', {
				kind: 'postType',
				name: postType,
			} ),
		} ),
		[ postType ]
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
	const tableView = useMemo(
		() => ( { ...defaultView, type: 'table' } ) as View,
		[ defaultView ]
	);
	const activeViewOverrides = useMemo( () => {
		const { type, ...overrides } = getActiveViewOverrides( viewList, slug );
		return overrides;
	}, [ viewList, slug ] );
	const { view, isModified, updateView, resetToDefault } = useView( {
		kind: 'postType',
		name: postType,
		slug: 'manage',
		defaultView: tableView,
		defaultLayouts: tableLayouts,
		activeViewOverrides,
		queryParams,
		onChangeQueryParams: ( params: { page?: number; search?: string } ) =>
			setQueryParams( ( current ) => ( { ...current, ...params } ) ),
	} );

	const hasTaxonomies = !! postTypeObject?.taxonomies?.length;
	const taxonomies = useSelect(
		( select ) =>
			hasTaxonomies
				? select( coreStore ).getTaxonomies( { type: postType } )
				: undefined,
		[ hasTaxonomies, postType ]
	);
	const query = useMemo(
		() => viewToQuery( view, postType, taxonomies ?? [] ),
		[ view, postType, taxonomies ]
	);
	const {
		records: posts,
		totalItems,
		totalPages,
		isResolving,
		hasResolved,
	} = useEntityRecordsWithPermissions( 'postType', postType, query );

	const allFields = usePostFields( { postType } );
	// The status tabs do the filtering by status.
	const fields = useMemo(
		() =>
			allFields
				.filter(
					( field: { id: string } ) =>
						field.id !== 'status' || slug === 'all'
				)
				.map( ( field: { id: string } ) =>
					field.id === 'status'
						? { ...field, filterBy: false }
						: field
				),
		[ allFields, slug ]
	);

	const postTypeActions: Action< Post >[] = usePostActions( {
		postType,
		context: 'list',
		onActionPerformed: ( actionId: string, items: Post[] ) => {
			refreshViewCounts();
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

	const actions = useMemo( () => {
		const isNotTrashed = ( post: Post ) =>
			// The REST API returns trashed posts, though `status` doesn't
			// include it among the assignable statuses.
			( post.status as string ) !== 'trash';
		const quickEdit: Action< Post > = {
			id: 'quick-edit',
			label: ( items ) =>
				items.length > 1 ? __( 'Bulk edit' ) : __( 'Quick edit' ),
			icon: drawerRight,
			isPrimary: true,
			supportsBulk: true,
			isEligible: isNotTrashed,
			callback( items ) {
				onQuickEdit( items.map( getItemId ) );
			},
		};
		return [ quickEdit, ...postTypeActions ];
	}, [ postTypeActions, onQuickEdit ] );

	return (
		<Drawer.Content className="routes-post-list__manage-content">
			<div className="routes-post-list__manage-toolbar">
				{ viewList && viewList.length > 1 && (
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
									<ViewTabCount count={ entry.count } />
								</Tabs.Tab>
							) ) }
						</Tabs.List>
					</Tabs.Root>
				) }
				{ onAddItem &&
					canCreate &&
					postTypeObject?.labels?.add_new_item && (
						<Button
							size="compact"
							onClick={ () => {
								onOpenChange( false );
								onAddItem();
							} }
						>
							{ postTypeObject.labels.add_new_item }
						</Button>
					) }
			</div>
			<DataViews
				data={ posts }
				fields={ fields }
				view={ view }
				onChangeView={ updateView }
				actions={ actions }
				isLoading={ isResolving || ! hasResolved }
				paginationInfo={ { totalItems, totalPages } }
				defaultLayouts={ tableLayouts }
				getItemId={ getItemId }
				getItemLevel={ getItemLevel }
				selection={ selection }
				onChangeSelection={ setSelection }
				onReset={ isModified ? resetToDefault : false }
				// The drawer is for acting on many posts at once. Posts open
				// from the rail's lists, so titles aren't links.
				isItemClickable={ () => false }
			/>
		</Drawer.Content>
	);
}
