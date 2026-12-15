import type { ReactElement } from 'react';
import clsx from 'clsx';
import {
	__experimentalTreeGridRow as TreeGridRow,
	__experimentalTreeGridCell as TreeGridCell,
} from '@wordpress/components';
import { memo } from '@wordpress/element';
import { AsyncModeProvider, useSelect } from '@wordpress/data';
import { Appender } from './appender';
import ListViewBlock from './block';
import {
	useInsertedBlockClientId,
	useListViewContext,
	useListViewTreeState,
} from './context';
import {
	BLOCK_LIST_ITEM_HEIGHT,
	countBlocks,
	getDragDisplacementValues,
	isClientIdSelected,
} from './utils';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import type { ListViewBranchProps } from './types';

const noop = () => {};

function ListViewBranch( props: ListViewBranchProps ) {
	const {
		blocks,
		selectBlock = noop,
		showBlockMovers,
		selectedClientIds,
		level = 1,
		path = '',
		isBranchSelected = false,
		listPosition = 0,
		fixedListWindow,
		isExpanded,
		expandedLevels,
		parentId,
		isSyncedBranch = false,
		showAppender: showAppenderProp = true,
		showInnerBlockAppenders = false,
		isLastBranch = true,
	} = props;
	// How many levels, from this list's own, are expanded unless expanded or
	// collapsed by hand.
	let levelsExpandedByDefault = 0;
	if ( isExpanded ) {
		levelsExpandedByDefault =
			expandedLevels === undefined
				? Infinity
				: expandedLevels - level + 1;
	}

	const isTopLevel = level === 1;

	const { canParentExpand, isParentSynced } = useSelect(
		( select ) => {
			if ( ! parentId ) {
				return { canParentExpand: true, isParentSynced: false };
			}
			const { canEditBlock, isSyncedBlock } = unlock(
				select( blockEditorStore )
			);
			return {
				canParentExpand: canEditBlock( parentId ),
				isParentSynced: isSyncedBlock( parentId ),
			};
		},
		[ parentId ]
	);

	const syncedBranch = isSyncedBranch || isParentSynced;

	const {
		appendableClientIds,
		blockDropPosition,
		blockDropTargetIndex,
		firstDraggedBlockIndex,
		blockIndexes,
		expansionState,
		draggedClientIds,
	} = useListViewTreeState();
	const insertedBlockClientId = useInsertedBlockClientId();
	const canAppend = ( clientId: string ) =>
		!! appendableClientIds[ clientId ];

	// With nested appenders, every rendered list ends with an appender. A
	// collapsed list renders no branch, so expanding a block is what shows the
	// appender for its items.
	const showAppender = isTopLevel
		? showAppenderProp
		: !! parentId && canAppend( parentId );
	// A block that offers no appender offers none for anything inside it
	// either, such as the pages a Page List shows.
	const showDescendantAppenders = isTopLevel
		? showInnerBlockAppenders
		: showAppender;

	if ( ! canParentExpand ) {
		return null;
	}

	const filteredBlocks = blocks.filter( Boolean );
	const blockCount = filteredBlocks.length;
	// The appender means an extra row in List View, so add 1 to the row count.
	const rowCount = showAppender ? blockCount + 1 : blockCount;
	let nextPosition = listPosition;

	const rows: ReactElement[] = [];

	// A run of blocks outside of the render window becomes one spacer row that
	// stands in for their height.
	let placeholderRows = 0;
	let placeholderKey: string | undefined;

	// Adds the pending placeholder row, if there is one. Call before
	// adding a real row.
	const pushPlaceholderRow = () => {
		if ( ! placeholderRows ) {
			return;
		}
		rows.push(
			<tr key={ `placeholder-${ placeholderKey }` }>
				<td
					className="block-editor-list-view-placeholder"
					style={ {
						height: placeholderRows * BLOCK_LIST_ITEM_HEIGHT,
					} }
				/>
			</tr>
		);
		placeholderRows = 0;
		placeholderKey = undefined;
	};

	filteredBlocks.forEach( ( block, index ) => {
		const { clientId, innerBlocks } = block;

		// The next sibling is offset by this block's subtree.
		const blockListPosition = nextPosition;
		const blockRowCount = countBlocks(
			block,
			expansionState,
			draggedClientIds,
			levelsExpandedByDefault,
			canAppend
		);
		nextPosition += blockRowCount;

		const isDragged = !! draggedClientIds?.includes( clientId );

		const { start, end, focusedClientId } = fixedListWindow;
		// A block counts as in view when any row of its subtree is, so the
		// ancestors of every rendered row stay mounted and Arrow Left can
		// reach the parent.
		const blockInView = blockListPosition < end && nextPosition > start;

		const position = index + 1;
		const updatedPath =
			path.length > 0 ? `${ path }_${ position }` : `${ position }`;
		const hasNestedBlocks = !! innerBlocks?.length;

		// An empty block with an appender row has a list to show, the
		// appender for its first item, so it is expanded or collapsed like any
		// other, and expanded unless collapsed by hand.
		let shouldExpand: boolean | undefined;
		if ( hasNestedBlocks ) {
			shouldExpand =
				expansionState[ clientId ] ?? levelsExpandedByDefault > 0;
		} else if ( ! isDragged && canAppend( clientId ) ) {
			shouldExpand = expansionState[ clientId ] ?? true;
		}

		// Make updates to the selected or dragged blocks synchronous,
		// but asynchronous for any other block. The block just inserted from
		// the appender is being edited through its popover, so its row stays
		// synchronous too, even though nothing is selected.
		const isSelected = isClientIdSelected( clientId, selectedClientIds );
		const isSync = isSelected || clientId === insertedBlockClientId;
		const isSelectedBranch =
			isBranchSelected || ( isSelected && hasNestedBlocks );

		const isFirstSelected = clientId === selectedClientIds[ 0 ];
		const isLastInList = isLastBranch && index === blockCount - 1;
		// Outside the window a row stays mounted when unmounting it would stop
		// its drag, drop focus, keep the selection from scrolling into view,
		// or leave Home and End without the list's first and last rows.
		const showBlock =
			blockInView ||
			isDragged ||
			clientId === focusedClientId ||
			isFirstSelected ||
			( level === 1 && index === 0 ) ||
			isLastInList;

		// An expanded empty block that takes items gets a branch that holds
		// only its appender, which then stays put as the first item is added.
		const showNestedBlocks = ! isDragged && !! shouldExpand;

		if ( ! showBlock ) {
			placeholderRows += 1;
			placeholderKey ??= clientId;

			// Inner blocks of an off-window block may still be in view.
			if ( ! showNestedBlocks ) {
				return;
			}
		}

		pushPlaceholderRow();

		// Determine the displacement of the block while dragging. This
		// works out whether the current block should be displaced up or
		// down, relative to the dragged blocks and the drop target.
		const { displacement, isAfterDraggedBlocks, isNesting } =
			getDragDisplacementValues( {
				blockIndexes,
				blockDropTargetIndex,
				blockDropPosition,
				clientId,
				firstDraggedBlockIndex,
				isDragged,
			} );

		rows.push(
			<AsyncModeProvider key={ clientId } value={ ! isSync }>
				{ showBlock && (
					<ListViewBlock
						clientId={ clientId }
						selectBlock={ selectBlock }
						isSelected={ isSelected }
						isBranchSelected={ isSelectedBranch }
						isDragged={ isDragged }
						level={ level }
						position={ position }
						rowCount={ rowCount }
						siblingBlockCount={ blockCount }
						showBlockMovers={ showBlockMovers }
						path={ updatedPath }
						isExpanded={ isDragged ? false : shouldExpand }
						selectedClientIds={ selectedClientIds }
						isSyncedBranch={ syncedBranch }
						displacement={ displacement }
						isAfterDraggedBlocks={ isAfterDraggedBlocks }
						isNesting={ isNesting }
					/>
				) }
				{ showNestedBlocks && (
					<ListViewBranch
						parentId={ clientId }
						blocks={ innerBlocks ?? [] }
						selectBlock={ selectBlock }
						showBlockMovers={ showBlockMovers }
						level={ level + 1 }
						path={ updatedPath }
						listPosition={ blockListPosition + 1 }
						fixedListWindow={ fixedListWindow }
						isBranchSelected={ isSelectedBranch }
						selectedClientIds={ selectedClientIds }
						isExpanded={ isExpanded }
						expandedLevels={ expandedLevels }
						isSyncedBranch={ syncedBranch }
						showInnerBlockAppenders={ showDescendantAppenders }
						isLastBranch={ isLastInList }
					/>
				) }
			</AsyncModeProvider>
		);
	} );

	pushPlaceholderRow();

	// A nested appender belongs to the list it adds to, so it shows as part
	// of a selected block, as that block's items do, even before the block
	// has any.
	const isAppenderInSelectedBranch =
		! isTopLevel &&
		( isBranchSelected ||
			( !! parentId &&
				isClientIdSelected( parentId, selectedClientIds ) ) );

	return (
		<>
			{ rows }
			{ showAppender && (
				<TreeGridRow
					className={ clsx( 'block-editor-list-view-appender-row', {
						'is-branch-selected': isAppenderInSelectedBranch,
						'is-synced-branch': syncedBranch,
					} ) }
					level={ level }
					setSize={ rowCount }
					positionInSet={ rowCount }
				>
					<TreeGridCell
						// A nested appender row spans the columns of an item's
						// actions, as an item without actions does, so its
						// background reaches the end of the row.
						colSpan={ isTopLevel ? undefined : 3 }
					>
						{ ( treeGridCellProps ) => (
							<Appender
								clientId={ parentId }
								nestingLevel={ level }
								blockCount={ blockCount }
								opensIntoOutline={ showInnerBlockAppenders }
								{ ...treeGridCellProps }
							/>
						) }
					</TreeGridCell>
				</TreeGridRow>
			) }
		</>
	);
}

export default memo( ListViewBranch );
