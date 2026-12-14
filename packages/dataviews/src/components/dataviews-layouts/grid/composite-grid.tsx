import clsx from 'clsx';
import type {
	ComponentProps,
	ReactElement,
	HTMLAttributes,
	CSSProperties,
} from 'react';
import { Flex, FlexItem, Composite } from '@wordpress/components';
import { Badge, Stack, Tooltip } from '@wordpress/ui';
import { __, sprintf } from '@wordpress/i18n';
import { useInstanceId, useMergeRefs } from '@wordpress/compose';
import {
	memo,
	useCallback,
	useContext,
	useMemo,
	useRef,
	useState,
	forwardRef,
} from '@wordpress/element';
import { inertValue } from '@wordpress/react-inert-value';
import { MEDIA_ASPECT_RATIOS } from '../../../constants';
import ItemActions from '../../dataviews-item-actions';
import DataViewsSelectionCheckbox from '../../dataviews-selection-checkbox';
import DataViewsContext from '../../dataviews-context';
import {
	useHasAPossibleBulkAction,
	useSomeItemHasAPossibleBulkAction,
} from '../../dataviews-bulk-actions';
import type {
	Action,
	NormalizedField,
	ViewGrid as ViewGridType,
} from '../../../types';
import type { SetSelection } from '../../../types/private';
import type { ItemSelectionHandler } from '../utils/use-selection-props';
import { ItemClickWrapper } from '../utils/item-click-wrapper';
import { useGridColumns } from './preview-size-picker';
import { GridItems } from '../utils/grid-items';
import {
	useObservedItem,
	usePlaceholdersNeeded,
} from '../utils/use-infinite-scroll';

function chunk< T >( array: T[], size: number ): T[][] {
	const chunks: T[][] = [];
	for ( let i = 0, j = array.length; i < j; i += size ) {
		chunks.push( array.slice( i, i + size ) );
	}
	return chunks;
}

// The props of an item, apart from the ones of its element.
interface GridItemOwnProps< Item > {
	// The parts of the view an item depends on, rather than the view: an item
	// would otherwise re-render for every change to the view, such as each
	// update of the search.
	showTitle: boolean;
	showMedia: boolean;
	showDescription: boolean;
	itemId: string;
	isSelected: boolean;
	onChangeSelection: SetSelection;
	onClickItem?: ( item: Item ) => void;
	renderItemLink?: (
		props: {
			item: Item;
		} & ComponentProps< 'a' >
	) => ReactElement;
	isItemClickable: ( item: Item ) => boolean;
	item: Item;
	actions: Action< Item >[];
	titleField?: NormalizedField< Item >;
	mediaField?: NormalizedField< Item >;
	descriptionField?: NormalizedField< Item >;
	regularFields: NormalizedField< Item >[];
	badgeFields: NormalizedField< Item >[];
	hasBulkActions: boolean;
	config: {
		sizes: string;
	};
	posinset?: number;
	setsize?: number;
	intersectionObserver?: IntersectionObserver | null;
}

type GridItemProps< Item > = GridItemOwnProps< Item > &
	HTMLAttributes< HTMLDivElement >;

// The media can never grow past twice the largest preview size (430px, see
// ./preview-size-picker.tsx) plus the gaps: once there is room for another
// column, the items shrink to make room for it.
const MEDIA_CONFIG = { sizes: '900px' };

type GridItemContentProps< Item > = Omit<
	GridItemOwnProps< Item >,
	'posinset' | 'setsize' | 'intersectionObserver'
> & {
	hasBulkAction: boolean;
};

// The content of an item, apart from its element. The element re-renders
// whenever the grid moves the keyboard focus to or from it, and as the items
// register with the grid when they mount. None of that concerns the content,
// which only re-renders when one of its props changes.
function UnmemoizedGridItemContent< Item >( {
	showTitle,
	showMedia,
	showDescription,
	itemId,
	isSelected,
	onChangeSelection,
	onClickItem,
	isItemClickable,
	renderItemLink,
	item,
	actions,
	mediaField,
	titleField,
	descriptionField,
	regularFields,
	badgeFields,
	hasBulkActions,
	hasBulkAction,
	config,
}: GridItemContentProps< Item > ) {
	const instanceId = useInstanceId( UnmemoizedGridItemContent );

	const mediaPlaceholder = (
		<span className="dataviews-view-grid__media-placeholder" />
	);
	const rendersMediaField = showMedia && mediaField?.render;
	const renderedMediaField = rendersMediaField ? (
		<mediaField.render
			item={ item }
			field={ mediaField }
			config={ config }
		/>
	) : (
		mediaPlaceholder
	);
	const renderedTitleField =
		showTitle && titleField?.render ? (
			<titleField.render item={ item } field={ titleField } />
		) : null;
	let mediaA11yProps;
	let titleA11yProps;
	if ( isItemClickable( item ) && onClickItem ) {
		if ( renderedTitleField ) {
			mediaA11yProps = {
				'aria-labelledby': `dataviews-view-grid__title-field-${ instanceId }`,
			};
			titleA11yProps = {
				id: `dataviews-view-grid__title-field-${ instanceId }`,
			};
		} else {
			// With no visible title to point at, label the clickable media
			// area with the item's title so it isn't announced generically.
			mediaA11yProps = {
				'aria-label':
					titleField?.getValueFormatted( {
						item,
						field: titleField,
					} ) || __( 'Navigate to item' ),
			};
		}
	}
	return (
		<>
			<ItemClickWrapper
				item={ item }
				isItemClickable={ isItemClickable }
				onClickItem={ onClickItem }
				renderItemLink={ renderItemLink }
				className={ clsx( 'dataviews-view-grid__media', {
					'dataviews-view-grid__media--placeholder':
						! rendersMediaField,
				} ) }
				{ ...mediaA11yProps }
			>
				{ renderedMediaField }
			</ItemClickWrapper>
			{ hasBulkActions && (
				<DataViewsSelectionCheckbox
					item={ item }
					id={ itemId }
					isSelected={ isSelected }
					onChangeSelection={ onChangeSelection }
					titleField={ titleField }
					disabled={ ! hasBulkAction }
				/>
			) }
			{ !! actions?.length && (
				<div className="dataviews-view-grid__media-actions">
					<ItemActions item={ item } actions={ actions } isCompact />
				</div>
			) }
			<Stack direction="column" gap="xs">
				{ showTitle && (
					<div className="dataviews-view-grid__title-actions">
						<ItemClickWrapper
							item={ item }
							isItemClickable={ isItemClickable }
							onClickItem={ onClickItem }
							renderItemLink={ renderItemLink }
							className="dataviews-view-grid__title-field dataviews-title-field"
							{ ...titleA11yProps }
							title={
								titleField?.getValueFormatted( {
									item,
									field: titleField,
								} ) || undefined
							}
						>
							{ renderedTitleField }
						</ItemClickWrapper>
					</div>
				) }
				{ showDescription && descriptionField?.render && (
					<descriptionField.render
						item={ item }
						field={ descriptionField }
					/>
				) }
				{ !! badgeFields?.length && (
					<Stack
						direction="row"
						className="dataviews-view-grid__badge-fields"
						gap="sm"
						wrap="wrap"
						align="top"
						justify="flex-start"
					>
						{ badgeFields.map( ( field ) => {
							return (
								/* @ts-expect-error `Badge` is text-only, but a badge field renders whatever its `render` returns. */
								<Badge
									key={ field.id }
									className="dataviews-view-grid__field-value"
								>
									<field.render
										item={ item }
										field={ field }
									/>
								</Badge>
							);
						} ) }
					</Stack>
				) }
				{ !! regularFields?.length && (
					<Stack
						direction="column"
						className="dataviews-view-grid__fields"
						gap="xs"
					>
						{ regularFields.map( ( field ) => {
							return (
								<Flex
									className="dataviews-view-grid__field"
									key={ field.id }
									gap={ 1 }
									justify="flex-start"
									expanded
									style={ { height: 'auto' } }
									direction="row"
								>
									<>
										<Tooltip.Root>
											<Tooltip.Trigger
												render={
													<FlexItem className="dataviews-view-grid__field-name">
														{ field.header }
													</FlexItem>
												}
											/>
											<Tooltip.Popup>
												{ field.label }
											</Tooltip.Popup>
										</Tooltip.Root>
										<FlexItem
											className="dataviews-view-grid__field-value"
											style={ { maxHeight: 'none' } }
										>
											<field.render
												item={ item }
												field={ field }
											/>
										</FlexItem>
									</>
								</Flex>
							);
						} ) }
					</Stack>
				) }
			</Stack>
		</>
	);
}

const GridItemContent = memo(
	UnmemoizedGridItemContent
) as typeof UnmemoizedGridItemContent;

const GridItem = forwardRef< HTMLDivElement, GridItemProps< any > >(
	function UnforwardedGridItem(
		{
			showTitle,
			showMedia,
			showDescription,
			itemId,
			isSelected,
			onChangeSelection,
			onClickItem,
			isItemClickable,
			renderItemLink,
			item,
			actions,
			mediaField,
			titleField,
			descriptionField,
			regularFields,
			badgeFields,
			hasBulkActions,
			config,
			posinset,
			setsize,
			intersectionObserver,
			...props
		},
		forwardedRef
	) {
		const hasBulkAction = useHasAPossibleBulkAction( actions, item );
		const elementRef = useRef< HTMLDivElement | null >( null );

		// Merge refs callback
		const setRefs = useCallback(
			( node: HTMLDivElement | null ) => {
				elementRef.current = node;
				if ( typeof forwardedRef === 'function' ) {
					forwardedRef( node );
				} else if ( forwardedRef ) {
					forwardedRef.current = node;
				}
			},
			[ forwardedRef ]
		);
		useObservedItem( elementRef, posinset, intersectionObserver );
		return (
			<Stack
				direction="column"
				{ ...props }
				ref={ setRefs }
				aria-setsize={ setsize }
				aria-posinset={ posinset }
				className={ clsx(
					props.className,
					'dataviews-view-grid__row__gridcell',
					'dataviews-view-grid__card',
					{
						'is-selected': hasBulkAction && isSelected,
					}
				) }
			>
				<GridItemContent
					showTitle={ showTitle }
					showMedia={ showMedia }
					showDescription={ showDescription }
					itemId={ itemId }
					isSelected={ isSelected }
					onChangeSelection={ onChangeSelection }
					onClickItem={ onClickItem }
					isItemClickable={ isItemClickable }
					renderItemLink={ renderItemLink }
					item={ item }
					actions={ actions }
					mediaField={ mediaField }
					titleField={ titleField }
					descriptionField={ descriptionField }
					regularFields={ regularFields }
					badgeFields={ badgeFields }
					hasBulkActions={ hasBulkActions }
					hasBulkAction={ hasBulkAction }
					config={ config }
				/>
			</Stack>
		);
	}
) as < Item >(
	props: GridItemProps< Item > & {
		ref?: React.ForwardedRef< HTMLDivElement >;
	}
) => React.ReactNode;

interface GridCellProps< Item > extends GridItemOwnProps< Item > {
	role: 'gridcell' | 'article';
	// The row the item belongs to, for the arrow keys. The item is not a child
	// of its row element.
	rowId?: string;
	onItemMouseDown: ItemSelectionHandler;
	onItemClickCapture: ItemSelectionHandler;
}

// A cell only re-renders when one of its props changes, so every prop is
// either a primitive or keeps its identity across the renders of the grid:
// selecting an item, for instance, only re-renders the cells whose
// `isSelected` changed. Keep it that way when adding props, and don't read
// `DataViewsContext` in a cell or its item, as that would re-render all of
// them whenever anything in the context changes.
function UnmemoizedGridCell< Item >( {
	role,
	rowId,
	onItemMouseDown,
	onItemClickCapture,
	...itemProps
}: GridCellProps< Item > ) {
	const { itemId } = itemProps;
	return (
		<Composite.Item
			// @ts-expect-error Ariakit's `rowId` is passed through to its item,
			// but `Composite.Item` does not declare it yet.
			rowId={ rowId }
			render={ ( props ) => (
				<GridItem
					{ ...props }
					{ ...itemProps }
					id={ itemId }
					role={ role }
					onMouseDown={ ( event ) => {
						props.onMouseDown?.( event );
						onItemMouseDown( itemId, event );
					} }
					onClickCapture={ ( event ) => {
						props.onClickCapture?.( event );
						onItemClickCapture( itemId, event );
					} }
				/>
			) }
		/>
	);
}

const GridCell = memo( UnmemoizedGridCell ) as typeof UnmemoizedGridCell;

interface CompositeGridProps< Item > {
	data: Item[];
	isInfiniteScroll: boolean;
	className?: string;
	inert?: boolean;
	isLoading?: boolean;
	view: ViewGridType;
	fields: NormalizedField< Item >[];
	selection: string[];
	onChangeSelection: SetSelection;
	onClickItem?: ( item: Item ) => void;
	isItemClickable: ( item: Item ) => boolean;
	renderItemLink?: (
		props: {
			item: Item;
		} & ComponentProps< 'a' >
	) => ReactElement;
	getItemId: ( item: Item ) => string;
	actions: Action< Item >[];
	onItemMouseDown: ItemSelectionHandler;
	onItemClickCapture: ItemSelectionHandler;
}

export default function CompositeGrid< Item >( {
	data,
	isInfiniteScroll,
	className,
	inert = false,
	isLoading,
	view,
	fields,
	selection,
	onChangeSelection,
	onClickItem,
	isItemClickable,
	renderItemLink,
	getItemId,
	actions,
	onItemMouseDown,
	onItemClickCapture,
}: CompositeGridProps< Item > ) {
	const { paginationInfo, resizeObserverRef, intersectionObserver } =
		useContext( DataViewsContext );
	const selectedIds = useMemo( () => new Set( selection ), [ selection ] );
	const { showTitle = true, showMedia = true, showDescription = true } = view;
	const gridColumns = useGridColumns();
	const rowIdPrefix = useInstanceId(
		CompositeGrid,
		'dataviews-view-grid-row'
	);
	// The items are split in rows by the number of columns, which depends on
	// the width of the grid. The width is measured as the grid attaches, so
	// the items are only rendered from then on: rendering them before would
	// put each of them in its own row, only to unmount them all and mount
	// them again in their actual rows right after.
	const [ isAttached, setIsAttached ] = useState( false );
	const attachedRef = useCallback( ( element: HTMLDivElement | null ) => {
		if ( element ) {
			setIsAttached( true );
		}
	}, [] );
	const gridRef = useMergeRefs( [ resizeObserverRef, attachedRef ] );
	// Consumer-configured shape for item previews, validated against the
	// presets (like `density`) so arbitrary values are ignored, and surfaced
	// to CSS as a custom property the media field's stylesheet reads. Always
	// set (with the square default), so an identically-named variable set by
	// a consumer on an ancestor can't leak into the previews when the view
	// doesn't configure a ratio.
	const gridStyle = {
		'--wp-dataviews-media-aspect-ratio':
			view.layout?.aspectRatio &&
			MEDIA_ASPECT_RATIOS.includes( view.layout.aspectRatio )
				? view.layout.aspectRatio
				: '1/1',
	} as CSSProperties;
	// `mediaFit` is a class rather than a custom property (unlike the aspect
	// ratio above) because it switches the preview box's background token as
	// well as its `object-fit`, which a custom property can't do.
	const isMediaContain = view.layout?.mediaFit === 'contain';
	const hasBulkActions = useSomeItemHasAPossibleBulkAction( actions, data );
	const titleField = fields.find(
		( field ) => field.id === view?.titleField
	);
	const mediaField = fields.find(
		( field ) => field.id === view?.mediaField
	);
	const descriptionField = fields.find(
		( field ) => field.id === view?.descriptionField
	);
	// Memoized so the items, which receive them, are not re-rendered for them.
	const visibleFieldIds = view.fields;
	const badgeFieldIds = view.layout?.badgeFields;
	const { regularFields, badgeFields } = useMemo(
		() =>
			( visibleFieldIds ?? [] ).reduce(
				(
					accumulator: Record< string, NormalizedField< Item >[] >,
					fieldId
				) => {
					const field = fields.find( ( f ) => f.id === fieldId );
					if ( ! field ) {
						return accumulator;
					}
					// If the field is a badge field, add it to the badgeFields array
					// otherwise add it to the rest visibleFields array.
					const key = badgeFieldIds?.includes( fieldId )
						? 'badgeFields'
						: 'regularFields';
					accumulator[ key ].push( field );
					return accumulator;
				},
				{ regularFields: [], badgeFields: [] }
			),
		[ visibleFieldIds, badgeFieldIds, fields ]
	);

	const totalRows = Math.ceil( data.length / gridColumns );

	// Calculate placeholders needed for infinite scroll
	const placeholdersNeeded = usePlaceholdersNeeded(
		data,
		isInfiniteScroll,
		gridColumns
	);

	return (
		<>
			{
				// Render infinite scroll layout (no rows, feed semantics)
				isInfiniteScroll && (
					<Composite
						render={
							<GridItems
								className={ clsx(
									'dataviews-view-grid-infinite-scroll',
									className,
									{
										[ `has-${ view.layout?.density }-density` ]:
											view.layout?.density &&
											[
												'compact',
												'comfortable',
											].includes( view.layout.density ),
										'has-media-fit-contain': isMediaContain,
									}
								) }
								previewSize={ view.layout?.previewSize }
								style={ gridStyle }
								aria-busy={ isLoading }
								ref={ resizeObserverRef }
							/>
						}
						role="feed"
						focusWrap
						inert={ inertValue( inert ) }
					>
						{ /* Render placeholders for unloaded items in first row */ }
						{ Array.from( { length: placeholdersNeeded } ).map(
							( _, index ) => (
								<Composite.Item
									key={ `placeholder-${ index }` }
									render={ ( props ) => (
										<Stack
											{ ...props }
											direction="column"
											role="article"
											className="dataviews-view-grid__row__gridcell dataviews-view-grid__card dataviews-view-grid__placeholder"
										/>
									) }
									aria-hidden
									tabIndex={ -1 }
								/>
							)
						) }
						{ data.map( ( item ) => {
							const itemId = getItemId( item );
							return (
								<GridCell
									key={ itemId }
									itemId={ itemId }
									role="article"
									showTitle={ showTitle }
									showMedia={ showMedia }
									showDescription={ showDescription }
									isSelected={ selectedIds.has( itemId ) }
									onChangeSelection={ onChangeSelection }
									onClickItem={ onClickItem }
									isItemClickable={ isItemClickable }
									renderItemLink={ renderItemLink }
									item={ item }
									actions={ actions }
									onItemMouseDown={ onItemMouseDown }
									onItemClickCapture={ onItemClickCapture }
									mediaField={ mediaField }
									titleField={ titleField }
									descriptionField={ descriptionField }
									regularFields={ regularFields }
									badgeFields={ badgeFields }
									hasBulkActions={ hasBulkActions }
									// Use position from item for infinite scroll
									posinset={ ( item as any ).position }
									setsize={ paginationInfo.totalItems }
									intersectionObserver={
										intersectionObserver
									}
									config={ MEDIA_CONFIG }
								/>
							);
						} ) }
					</Composite>
				)
			}
			{
				// Render standard grid layout (with rows, grid semantics)
				! isInfiniteScroll && (
					<Composite
						role="grid"
						style={ {
							...gridStyle,
							gridTemplateColumns: `repeat( ${ gridColumns }, minmax(0, 1fr) )`,
						} }
						className={ clsx( 'dataviews-view-grid', className, {
							[ `has-${ view.layout?.density }-density` ]:
								view.layout?.density &&
								[ 'compact', 'comfortable' ].includes(
									view.layout.density
								),
							'has-media-fit-contain': isMediaContain,
						} ) }
						focusWrap
						aria-busy={ isLoading }
						aria-rowcount={ totalRows }
						ref={ gridRef }
						inert={ inertValue( inert ) }
					>
						{ /*
						 * The items are siblings, not children of their row. A row
						 * is an empty element that owns its items through
						 * `aria-owns`, and each item is told its row for the arrow
						 * keys. When the number of columns changes, only the rows
						 * and the `rowId` of the items change: the items stay
						 * mounted, where moving them to another row element would
						 * unmount and mount each of them.
						 *
						 * The rows are in a group of their own, because adding or
						 * removing a sibling of the items makes WebKit work out
						 * the style of every item again.
						 */ }
						<div
							role="rowgroup"
							className="dataviews-view-grid__rows"
						>
							{ ( isAttached
								? chunk( data, gridColumns )
								: []
							).map( ( row, i ) => (
								<div
									key={ i }
									role="row"
									aria-rowindex={ i + 1 }
									aria-label={ sprintf(
										/* translators: %d: The row number in the grid */
										__( 'Row %d' ),
										i + 1
									) }
									aria-owns={ row
										.map( getItemId )
										.join( ' ' ) }
									className="dataviews-view-grid__row"
								/>
							) ) }
						</div>
						{ ( isAttached ? data : [] ).map( ( item, index ) => {
							const itemId = getItemId( item );
							return (
								<GridCell
									key={ itemId }
									itemId={ itemId }
									rowId={ `${ rowIdPrefix }-${ Math.floor(
										index / gridColumns
									) }` }
									role="gridcell"
									showTitle={ showTitle }
									showMedia={ showMedia }
									showDescription={ showDescription }
									isSelected={ selectedIds.has( itemId ) }
									onChangeSelection={ onChangeSelection }
									onClickItem={ onClickItem }
									isItemClickable={ isItemClickable }
									renderItemLink={ renderItemLink }
									item={ item }
									actions={ actions }
									onItemMouseDown={ onItemMouseDown }
									onItemClickCapture={ onItemClickCapture }
									mediaField={ mediaField }
									titleField={ titleField }
									descriptionField={ descriptionField }
									regularFields={ regularFields }
									badgeFields={ badgeFields }
									hasBulkActions={ hasBulkActions }
									config={ MEDIA_CONFIG }
								/>
							);
						} ) }
					</Composite>
				)
			}
		</>
	);
}
