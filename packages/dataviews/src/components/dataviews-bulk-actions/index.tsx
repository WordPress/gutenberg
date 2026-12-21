import clsx from 'clsx';
import { __ } from '@wordpress/i18n';
import {
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { useRegistry } from '@wordpress/data';
import { closeSmall, chevronDown } from '@wordpress/icons';
import { useViewportMatch } from '@wordpress/compose';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of Button, pending WordPress/gutenberg#76135.
	Button,
	Checkbox,
	Field,
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of Menu, pending WordPress/gutenberg#76135.
	Menu,
	Stack,
	Tooltip,
} from '@wordpress/ui';
import DataViewsContext from '../dataviews-context';
import { ActionModal } from '../dataviews-item-actions';
import type { Action, ActionModal as ActionModalType } from '../../types';
import type { SetSelection } from '../../types/private';
import type { ActionTriggerProps } from '../dataviews-item-actions';
import getFooterMessage from '../../utils/get-footer-message';
import getActionLabel from '../../utils/get-action-label';

export function hasAPossibleBulkAction< Item >(
	actions: Action< Item >[],
	item: Item
) {
	return actions.some(
		( action ) =>
			action.supportsBulk &&
			( ! action.isEligible || action.isEligible( item ) )
	);
}

export function useHasAPossibleBulkAction< Item >(
	actions: Action< Item >[],
	item: Item
) {
	return useMemo(
		() => hasAPossibleBulkAction( actions, item ),
		[ actions, item ]
	);
}

export function useSomeItemHasAPossibleBulkAction< Item >(
	actions: Action< Item >[],
	data: Item[]
) {
	return useMemo(
		() => data.some( ( item ) => hasAPossibleBulkAction( actions, item ) ),
		[ actions, data ]
	);
}

interface BulkSelectionCheckboxProps< Item > {
	selection: string[];
	onChangeSelection: SetSelection;
	data: Item[];
	actions: Action< Item >[];
	getItemId: ( item: Item ) => string;
	disableSelectAll?: boolean;
	checkboxRef?: React.Ref< HTMLSpanElement >;
	onClear?: () => void;
	onSelect?: () => void;
}

export function BulkSelectionCheckbox< Item >( {
	selection,
	onChangeSelection,
	data,
	actions,
	getItemId,
	disableSelectAll = false,
	checkboxRef,
	onClear,
	onSelect,
}: BulkSelectionCheckboxProps< Item > ) {
	const selectableItems = useMemo( () => {
		return data.filter( ( item ) => {
			return actions.some(
				( action ) =>
					action.supportsBulk &&
					( ! action.isEligible || action.isEligible( item ) )
			);
		} );
	}, [ data, actions ] );
	const selectedItems = data.filter(
		( item ) =>
			selection.includes( getItemId( item ) ) &&
			selectableItems.includes( item )
	);
	const hasSelection = selection.length > 0;
	const areAllSelected = selectedItems.length === selectableItems.length;

	if ( disableSelectAll ) {
		return (
			<Checkbox
				ref={ checkboxRef }
				checked={ hasSelection }
				disabled={ ! hasSelection }
				onCheckedChange={ () => {
					onClear?.();
					onChangeSelection( [] );
				} }
				aria-label={ __( 'Deselect all' ) }
			/>
		);
	}

	return (
		<Checkbox
			ref={ checkboxRef }
			checked={ areAllSelected }
			indeterminate={ ! areAllSelected && !! selectedItems.length }
			onCheckedChange={ () => {
				if ( areAllSelected ) {
					onClear?.();
					onChangeSelection( [] );
				} else {
					onSelect?.();
					onChangeSelection(
						selectableItems.map( ( item ) => getItemId( item ) )
					);
				}
			} }
			aria-label={
				areAllSelected ? __( 'Deselect all' ) : __( 'Select all' )
			}
		/>
	);
}

interface ActionButtonProps< Item > {
	action: Action< Item >;
	selectedItems: Item[];
	actionInProgress: string | null;
	onAction: ( action: Action< Item >, items: Item[] ) => void;
	isMenuItem?: boolean;
}

interface ToolbarContentProps< Item > {
	selection: string[];
	onChangeSelection: SetSelection;
	data: Item[];
	actions: Action< Item >[];
	getItemId: ( item: Item ) => string;
	isInfiniteScroll: boolean;
	selectionCheckboxRef?: React.Ref< HTMLSpanElement >;
	onActionInProgressChange?: ( inProgress: boolean ) => void;
	onClearSelection?: () => void;
}

function ActionTrigger< Item >( {
	action,
	onClick,
	isBusy,
	items,
}: ActionTriggerProps< Item > ) {
	const label = getActionLabel( action, items );

	return (
		<Button
			variant="outline"
			tone="neutral"
			size="compact"
			disabled={ !! action.disabled || isBusy }
			loading={ isBusy }
			onClick={ onClick }
			aria-haspopup={ 'RenderModal' in action ? 'dialog' : undefined }
		>
			{ label }
		</Button>
	);
}

const EMPTY_ARRAY: [] = [];

function ActionButton< Item >( {
	action,
	selectedItems,
	actionInProgress,
	onAction,
	isMenuItem,
}: ActionButtonProps< Item > ) {
	const selectedEligibleItems = useMemo(
		() =>
			selectedItems.filter(
				( item ) => ! action.isEligible || action.isEligible( item )
			),
		[ action, selectedItems ]
	);
	const onClick = () => {
		onAction( action, selectedEligibleItems );
	};
	const isBusy = actionInProgress === action.id;
	if ( isMenuItem ) {
		return (
			<Menu.Item
				onClick={ onClick }
				disabled={ !! action.disabled || isBusy }
				aria-haspopup={ 'RenderModal' in action ? 'dialog' : undefined }
			>
				<Menu.ItemLabel>
					{ getActionLabel( action, selectedEligibleItems, 'menu' ) }
				</Menu.ItemLabel>
			</Menu.Item>
		);
	}
	return (
		<ActionTrigger
			action={ action }
			onClick={ onClick }
			items={ selectedEligibleItems }
			isBusy={ isBusy }
		/>
	);
}

function renderBulkActionsContent< Item >(
	data: Item[],
	actions: Action< Item >[],
	getItemId: ( item: Item ) => string,
	isInfiniteScroll: boolean,
	selection: string[],
	actionsToShow: Action< Item >[],
	selectedItems: Item[],
	actionInProgress: string | null,
	onAction: ( action: Action< Item >, items: Item[] ) => void,
	onChangeSelection: SetSelection,
	totalItems: number,
	isMobile: boolean,
	toolbarRef: React.Ref< HTMLDivElement >,
	isClearSelectionIconOnly: boolean,
	selectionCheckboxRef?: React.Ref< HTMLSpanElement >,
	onClearSelection?: () => void
) {
	// Named for what it does, so it can't be read as closing the whole view.
	// Text next to the actions also keeps it in sight for screen magnifier
	// users. When the text doesn't fit, it's an icon with a tooltip instead,
	// on the same button, so it keeps focus when the view resizes.
	const clearSelection = selectedItems.length > 0 && (
		<Tooltip.Root disabled={ ! isClearSelectionIconOnly }>
			<Tooltip.Trigger
				// Overrides the root's `disabled`, so it repeats it. Like
				// `IconButton`, also keeps the tooltip closed while disabled.
				disabled={ ! isClearSelectionIconOnly || !! actionInProgress }
				render={
					<Button
						className="dataviews-bulk-actions__clear"
						variant="minimal"
						tone="neutral"
						size="compact"
						disabled={ !! actionInProgress }
						focusableWhenDisabled={ false }
						onClick={ () => {
							onClearSelection?.();
							onChangeSelection( EMPTY_ARRAY );
						} }
					/>
				}
			>
				<Button.Icon
					className="dataviews-bulk-actions__clear-icon"
					icon={ closeSmall }
				/>
				<span className="dataviews-bulk-actions__clear-text">
					{ __( 'Clear selection' ) }
				</span>
			</Tooltip.Trigger>
			<Tooltip.Popup>{ __( 'Clear selection' ) }</Tooltip.Popup>
		</Tooltip.Root>
	);
	const renderActions = ( isMenuItem = false ) =>
		actionsToShow.map( ( action ) => (
			<ActionButton
				key={ action.id }
				action={ action }
				selectedItems={ selectedItems }
				actionInProgress={ actionInProgress }
				onAction={ onAction }
				isMenuItem={ isMenuItem }
			/>
		) );
	return (
		<Stack
			ref={ toolbarRef }
			direction="row"
			className={ clsx( 'dataviews-bulk-actions', {
				'is-clear-selection-icon-only': isClearSelectionIconOnly,
			} ) }
			gap="md"
			align="center"
			justify="start"
		>
			<Field.Root
				render={ <Stack direction="row" gap="sm" align="center" /> }
			>
				<BulkSelectionCheckbox
					checkboxRef={ selectionCheckboxRef }
					selection={ selection }
					onChangeSelection={ onChangeSelection }
					data={ data }
					actions={ actions }
					getItemId={ getItemId }
					disableSelectAll={ isInfiniteScroll }
					onClear={ onClearSelection }
				/>
				{ ! selection.length && ! isInfiniteScroll && (
					<Field.Label variant="plain">
						{ __( 'Select all' ) }
					</Field.Label>
				) }
			</Field.Root>
			{ !! selection.length && (
				<span className="dataviews-bulk-actions-footer__item-count">
					{ getFooterMessage(
						selection.length,
						data.length,
						totalItems,
						isInfiniteScroll
					) }
				</span>
			) }
			<Stack
				direction="row"
				className="dataviews-bulk-actions__actions"
				gap="md"
				justify="start"
			>
				{ isMobile
					? actionsToShow.length > 0 && (
							<Menu.Root>
								<Menu.Trigger
									disabled={ !! actionInProgress }
									render={
										<Button
											variant="outline"
											tone="neutral"
											size="compact"
											loading={ !! actionInProgress }
										>
											{ __( 'Actions' ) }
											<Button.Icon icon={ chevronDown } />
										</Button>
									}
								/>
								<Menu.Popup>
									<Menu.Group>
										{ renderActions( true ) }
									</Menu.Group>
								</Menu.Popup>
							</Menu.Root>
						)
					: renderActions() }
			</Stack>
			{ clearSelection }
		</Stack>
	);
}

function BulkActionsContent< Item >( {
	selection,
	actions,
	onChangeSelection,
	data,
	getItemId,
	isInfiniteScroll,
	selectionCheckboxRef,
	onActionInProgressChange,
	onClearSelection,
}: ToolbarContentProps< Item > ) {
	const { paginationInfo } = useContext( DataViewsContext );
	// While an action runs, renders the toolbar as it was when the action
	// started. It takes whether "Clear selection" fits, as the view can still
	// resize.
	const [ pendingContent, setPendingContent ] =
		useState<
			( isClearSelectionIconOnly: boolean ) => React.JSX.Element
		>();
	const registry = useRegistry();
	const [ activeModal, setActiveModal ] = useState< {
		action: ActionModalType< Item >;
		items: Item[];
	} | null >( null );
	const onAction = async ( action: Action< Item >, items: Item[] ) => {
		if ( 'RenderModal' in action ) {
			setActiveModal( { action, items } );
			return;
		}
		setPendingContent( () => renderContent( action.id ) );
		onActionInProgressChange?.( true );
		try {
			await action.callback( items, { registry } );
		} finally {
			setPendingContent( undefined );
			onActionInProgressChange?.( false );
		}
	};
	const isMobile = useViewportMatch( 'medium', '<' );

	const bulkActions = useMemo(
		() => actions.filter( ( action ) => action.supportsBulk ),
		[ actions ]
	);
	const selectableItems = useMemo( () => {
		return data.filter( ( item ) => {
			return bulkActions.some(
				( action ) => ! action.isEligible || action.isEligible( item )
			);
		} );
	}, [ data, bulkActions ] );

	const selectedItems = useMemo( () => {
		return data.filter(
			( item ) =>
				selection.includes( getItemId( item ) ) &&
				selectableItems.includes( item )
		);
	}, [ selection, data, getItemId, selectableItems ] );

	const actionsToShow = useMemo(
		() =>
			actions.filter( ( action ) => {
				return (
					action.supportsBulk &&
					selectedItems.some(
						( item ) =>
							! action.isEligible || action.isEligible( item )
					)
				);
			} ),
		[ actions, selectedItems ]
	);
	// Whether "Clear selection" only fits as an icon. Measured with the text,
	// as it doesn't depend on the viewport but on the room the view and the
	// actions leave, which changes with their labels and translations.
	const toolbarRef = useRef< HTMLDivElement | null >( null );
	const setToolbar = useCallback( ( toolbar: HTMLDivElement | null ) => {
		toolbarRef.current = toolbar;
	}, [] );
	const [ isClearSelectionIconOnly, setIsClearSelectionIconOnly ] =
		useState( false );
	const updateClearSelectionFit = () => {
		const toolbar = toolbarRef.current;
		// Nothing to fit when nothing is selected. Checked on the toolbar, as
		// the one shown while an action runs keeps its selection.
		if ( ! toolbar?.querySelector( '.dataviews-bulk-actions__clear' ) ) {
			return;
		}
		const wasIconOnly = toolbar.classList.contains(
			'is-clear-selection-icon-only'
		);
		toolbar.classList.remove( 'is-clear-selection-icon-only' );
		// Only a scroll container counts its end padding in `scrollWidth`.
		const { overflow } = toolbar.style;
		toolbar.style.overflow = 'hidden';
		const isOverflowing = toolbar.scrollWidth > toolbar.clientWidth;
		toolbar.style.overflow = overflow;
		// Leave the class to the next render.
		toolbar.classList.toggle( 'is-clear-selection-icon-only', wasIconOnly );
		setIsClearSelectionIconOnly( isOverflowing );
	};
	// Measured whenever the content may have changed, e.g. the actions or the
	// count, and when the toolbar or its content resizes without a render, e.g.
	// when text spacing changes or a font loads. One observer for all of them,
	// so it measures once per frame however many of them resized.
	const resizeObserverRef = useRef< ResizeObserver >( undefined );
	const observedRef = useRef( new Set< Element >() );
	useLayoutEffect( () => {
		updateClearSelectionFit();
		const toolbar = toolbarRef.current;
		if ( ! toolbar || typeof ResizeObserver === 'undefined' ) {
			return;
		}
		resizeObserverRef.current ??= new ResizeObserver(
			updateClearSelectionFit
		);
		const resizeObserver = resizeObserverRef.current;
		const observed = observedRef.current;
		// The toolbar, and its children whose size decides whether the text
		// fits: the checkbox, the count, the actions and "Clear selection".
		const targets = new Set< Element >( [ toolbar, ...toolbar.children ] );
		// Only (un)observes what changed, as observing an element measures it.
		observed.forEach( ( element ) => {
			if ( ! targets.has( element ) ) {
				resizeObserver.unobserve( element );
				observed.delete( element );
			}
		} );
		targets.forEach( ( element ) => {
			if ( ! observed.has( element ) ) {
				resizeObserver.observe( element );
				observed.add( element );
			}
		} );
	} );
	useEffect( () => {
		const observed = observedRef.current;
		return () => {
			resizeObserverRef.current?.disconnect();
			resizeObserverRef.current = undefined;
			observed.clear();
		};
	}, [] );
	const renderContent =
		( actionInProgress: string | null ) => ( isIconOnly: boolean ) =>
			renderBulkActionsContent(
				data,
				actions,
				getItemId,
				isInfiniteScroll,
				selection,
				actionsToShow,
				selectedItems,
				actionInProgress,
				onAction,
				onChangeSelection,
				paginationInfo.totalItems,
				isMobile,
				setToolbar,
				isIconOnly,
				selectionCheckboxRef,
				onClearSelection
			);
	return (
		<>
			{ ( pendingContent ?? renderContent( null ) )(
				isClearSelectionIconOnly
			) }
			{ activeModal && (
				<ActionModal
					action={ activeModal.action }
					items={ activeModal.items }
					closeModal={ () => setActiveModal( null ) }
				/>
			) }
		</>
	);
}

interface BulkActionToolbarProps {
	selectionCheckboxRef?: React.Ref< HTMLSpanElement >;
	onActionInProgressChange?: ( inProgress: boolean ) => void;
	onClearSelection?: () => void;
}

export function BulkActionToolbar( {
	selectionCheckboxRef,
	onActionInProgressChange,
	onClearSelection,
}: BulkActionToolbarProps = {} ) {
	const {
		data,
		selection,
		actions = EMPTY_ARRAY,
		onChangeSelection,
		getItemId,
		view,
	} = useContext( DataViewsContext );
	return (
		<BulkActionsContent
			selectionCheckboxRef={ selectionCheckboxRef }
			onActionInProgressChange={ onActionInProgressChange }
			onClearSelection={ onClearSelection }
			selection={ selection }
			onChangeSelection={ onChangeSelection }
			data={ data }
			actions={ actions }
			getItemId={ getItemId }
			isInfiniteScroll={ !! view.infiniteScrollEnabled }
		/>
	);
}
