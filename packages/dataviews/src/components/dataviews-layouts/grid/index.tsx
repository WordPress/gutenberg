import clsx from 'clsx';
import {
	Button as WCButton,
	Spinner as WCSpinner,
} from '@wordpress/components';
import { useRef, useState } from '@wordpress/element';
import { __, isRTL, sprintf } from '@wordpress/i18n';
import { chevronDown, chevronLeft, chevronRight } from '@wordpress/icons';
import { inertValue } from '@wordpress/react-inert-value';
import { Collapsible, Stack, Text } from '@wordpress/ui';
import type { ViewGridProps } from '../../../types';
import useBulkActionsFocus from '../utils/use-bulk-actions-focus';
import getDataByGroup from '../utils/get-data-by-group';
import useSelectionProps from '../utils/use-selection-props';
import {
	BulkActionToolbar,
	hasAPossibleBulkAction,
	useSomeItemHasAPossibleBulkAction,
} from '../../dataviews-bulk-actions';
import CompositeGrid from './composite-grid';
import { useDelayedLoading } from '../../../hooks/use-delayed-loading';

function ViewGrid< Item >( {
	actions,
	data,
	fields,
	getItemId,
	isLoading,
	onChangeSelection,
	onClickItem,
	isItemClickable,
	renderItemLink,
	selection,
	view,
	className,
	empty,
}: ViewGridProps< Item > ) {
	const [ isActionInProgress, setIsActionInProgress ] = useState( false );
	// The groups the user has collapsed, by name, when `groupBy.isCollapsible`
	// is set. This is the state of the layout and not of the view, so a group
	// stays collapsed while the data is searched or filtered, and every group
	// starts expanded.
	const [ collapsedGroups, setCollapsedGroups ] = useState< Set< string > >(
		() => new Set()
	);
	const selectionCheckboxRef = useRef< HTMLSpanElement >( null );
	// The toolbar keeps its selection checkbox but removes the controls
	// that act on the selection, so move focus to the checkbox when an
	// interaction in the toolbar removes them.
	const focusAfterToggle = useBulkActionsFocus( {
		isShown: selection.length > 0 || isActionInProgress,
	} );
	const isDelayedLoading = useDelayedLoading( !! isLoading );
	const hasData = !! data?.length;
	const groupField = view.groupBy?.field
		? fields.find( ( f ) => f.id === view.groupBy?.field )
		: null;
	const dataByGroup = groupField ? getDataByGroup( data, groupField ) : null;
	const isInfiniteScroll = view.infiniteScrollEnabled && ! dataByGroup;
	// The selection hook must see every selectable item in render order so a
	// Shift+Click range can span groups and share a single anchor. Each
	// CompositeGrid renders one group, so derive it here from the flattened
	// group order rather than inside CompositeGrid.
	const orderedData = dataByGroup
		? Array.from( dataByGroup.values() ).flat()
		: data;
	const { getSelectionProps } = useSelectionProps( {
		data: orderedData,
		getItemId,
		isItemSelectable: ( item ) => hasAPossibleBulkAction( actions, item ),
		selection,
		onChangeSelection,
		selectionMode: 'multi',
		shouldSelectOnClick: false,
	} );
	const hasBulkActions = useSomeItemHasAPossibleBulkAction( actions, data );
	if ( ! hasData && ! isActionInProgress ) {
		return (
			<div
				className={ clsx( 'dataviews-no-results', {
					'is-refreshing': isDelayedLoading,
				} ) }
			>
				{ empty }
			</div>
		);
	}
	const gridProps = {
		className: clsx( className, {
			'is-refreshing': ! isInfiniteScroll && isDelayedLoading,
		} ),
		inert: ! isInfiniteScroll && !! isLoading,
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
		getSelectionProps,
	};
	// A collapsed group points its arrow forward, which is left in
	// right-to-left languages.
	const collapsedIcon = isRTL() ? chevronLeft : chevronRight;
	return (
		<>
			{ ( hasBulkActions || isActionInProgress ) && (
				<div
					className="dataviews-view-grid__bulk-actions-header"
					inert={ inertValue( !! isLoading ) }
				>
					<BulkActionToolbar
						selectionCheckboxRef={ selectionCheckboxRef }
						onActionInProgressChange={ setIsActionInProgress }
						onClearSelection={ () =>
							focusAfterToggle( selectionCheckboxRef )
						}
					/>
				</div>
			) }
			{
				// Render multiple groups.
				hasData && groupField && dataByGroup && (
					<Stack direction="column" gap="lg">
						{ Array.from( dataByGroup.entries() ).map(
							( [ groupName, groupItems ] ) => {
								const groupLabel =
									view.groupBy?.showLabel === false
										? groupName
										: sprintf(
												// translators: 1: The label of the field e.g. "Date". 2: The value of the field, e.g.: "May 2022".
												__( '%1$s: %2$s' ),
												groupField.label,
												groupName
											);
								if ( ! view.groupBy?.isCollapsible ) {
									return (
										<Stack
											direction="column"
											key={ groupName }
											gap="sm"
										>
											<h3 className="dataviews-view-grid__group-header">
												{ groupLabel }
											</h3>
											<CompositeGrid
												{ ...gridProps }
												data={ groupItems }
												isInfiniteScroll={ false }
											/>
										</Stack>
									);
								}

								// The same group, with a header that keeps its
								// heading level and wraps a button. A collapsed
								// group doesn't render its items.
								const isOpen =
									! collapsedGroups.has( groupName );
								return (
									<Collapsible.Root
										key={ groupName }
										render={
											<Stack
												direction="column"
												gap="sm"
											/>
										}
										open={ isOpen }
										onOpenChange={ ( open ) =>
											setCollapsedGroups(
												( previous ) => {
													const next = new Set(
														previous
													);
													if ( open ) {
														next.delete(
															groupName
														);
													} else {
														next.add( groupName );
													}
													return next;
												}
											)
										}
									>
										<h3 className="dataviews-view-grid__group-header is-collapsible">
											<Collapsible.Trigger
												render={
													<WCButton
														size="compact"
														icon={
															isOpen
																? chevronDown
																: collapsedIcon
														}
														iconPosition="right"
													/>
												}
											>
												<Text variant="heading-lg">
													{ groupLabel }
												</Text>
											</Collapsible.Trigger>
										</h3>
										<Collapsible.Panel>
											<CompositeGrid
												{ ...gridProps }
												data={ groupItems }
												isInfiniteScroll={ false }
											/>
										</Collapsible.Panel>
									</Collapsible.Root>
								);
							}
						) }
					</Stack>
				)
			}
			{
				// Render a single grid with all data.
				! dataByGroup && (
					<CompositeGrid
						{ ...gridProps }
						data={ data }
						isInfiniteScroll={ !! isInfiniteScroll }
					/>
				)
			}
			{ isInfiniteScroll && isLoading && (
				<p className="dataviews-loading-more">
					<WCSpinner />
				</p>
			) }
		</>
	);
}

export default ViewGrid;
