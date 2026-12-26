import clsx from 'clsx';
import { __, isRTL } from '@wordpress/i18n';
import { ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { VisuallyHidden } from '@wordpress/ui';
import {
	chevronLeft,
	chevronUp,
	chevronDown,
	chevronRight,
} from '@wordpress/icons';
import { useDispatch, useSelect } from '@wordpress/data';
import { useInstanceId } from '@wordpress/compose';
import BlockControls from '../block-controls';
import { useGetNumberOfBlocksBeforeCell } from './use-get-number-of-blocks-before-cell';
import { store as blockEditorStore } from '../../store';
import {
	DEFAULT_BLOCK_STYLE_STATE,
	getStyleForState,
	hasViewportBlockStyleState,
} from '../../hooks/block-style-state';
import { isPlainObject } from '../../utils/object';
import { getOverlappingGridItems, GridRect } from './utils';
import type { ChildLayoutBlockStyle } from '../../hooks/types';
import type { GridItemMoverProps, GridItemMoversProps } from './types';

export function GridItemMovers( {
	style,
	selectedState,
	isResponsiveEditing,
	parentLayout,
	onChange,
	gridClientId,
	blockClientId,
}: GridItemMoversProps ) {
	const { moveBlocksToPosition, __unstableMarkNextChangeAsNotPersistent } =
		useDispatch( blockEditorStore );
	const hasViewportState = hasViewportBlockStyleState( selectedState );
	const viewportStyle = hasViewportState
		? getStyleForState( style, {
				viewport: selectedState?.viewport,
				pseudo: DEFAULT_BLOCK_STYLE_STATE.pseudo,
			} )
		: undefined;
	const layout = {
		...( isPlainObject( style?.layout ) ? style.layout : {} ),
		...( isPlainObject( viewportStyle?.layout )
			? ( viewportStyle as ChildLayoutBlockStyle ).layout
			: {} ),
	};

	const columnStart = layout?.columnStart ?? 1;
	const rowStart = layout?.rowStart ?? 1;
	const columnSpan = layout?.columnSpan ?? 1;
	const rowSpan = layout?.rowSpan ?? 1;
	const columnEnd = columnStart + columnSpan - 1;
	const rowEnd = rowStart + rowSpan - 1;
	const columnCount = parentLayout?.columnCount;
	const rowCount = parentLayout?.rowCount;

	const getNumberOfBlocksBeforeCell = useGetNumberOfBlocksBeforeCell(
		gridClientId,
		// Items move only within a grid with a column count.
		columnCount!
	);
	const selectors = useSelect( blockEditorStore );
	const { canMove, siblingBehind, siblingInFront } = useSelect(
		( select ) => {
			const { canMoveBlocks, getBlockIndex } = select( blockEditorStore );
			const index = getBlockIndex( blockClientId );
			const overlappingItems = getOverlappingGridItems(
				select( blockEditorStore ),
				gridClientId,
				blockClientId,
				new GridRect( { columnStart, rowStart, columnSpan, rowSpan } )
			);
			return {
				canMove: canMoveBlocks( [ blockClientId ] ),
				siblingBehind: overlappingItems.findLast(
					( clientId ) => getBlockIndex( clientId ) < index
				),
				siblingInFront: overlappingItems.find(
					( clientId ) => getBlockIndex( clientId ) > index
				),
			};
		},
		[
			gridClientId,
			blockClientId,
			columnStart,
			rowStart,
			columnSpan,
			rowSpan,
		]
	);
	function moveToCell( column: number, row: number ) {
		// Block order is shared by all viewports.
		if ( hasViewportState ) {
			return;
		}
		// Block order is also the stacking order of overlapping items.
		if (
			getOverlappingGridItems(
				selectors,
				gridClientId,
				blockClientId,
				new GridRect( {
					columnStart: column,
					rowStart: row,
					columnSpan,
					rowSpan,
				} )
			).length
		) {
			return;
		}
		__unstableMarkNextChangeAsNotPersistent();
		moveBlocksToPosition(
			[ blockClientId ],
			gridClientId,
			gridClientId,
			getNumberOfBlocksBeforeCell( column, row )
		);
	}
	function movePastSibling( siblingClientId: string ) {
		moveBlocksToPosition(
			[ blockClientId ],
			gridClientId,
			gridClientId,
			selectors.getBlockIndex( siblingClientId )
		);
	}

	return (
		<BlockControls
			group={
				isResponsiveEditing && hasViewportState
					? 'style-state'
					: 'parent'
			}
		>
			<ToolbarGroup className="block-editor-grid-item-mover__move-button-container">
				<div className="block-editor-grid-item-mover__move-horizontal-button-container is-left">
					<GridItemMover
						icon={ isRTL() ? chevronRight : chevronLeft }
						label={ __( 'Move left' ) }
						description={ __( 'Move left' ) }
						isDisabled={ columnStart <= 1 }
						onClick={ () => {
							onChange( {
								columnStart: columnStart - 1,
							} );
							moveToCell( columnStart - 1, rowStart );
						} }
					/>
				</div>
				<div className="block-editor-grid-item-mover__move-vertical-button-container">
					<GridItemMover
						className="is-up-button"
						icon={ chevronUp }
						label={ __( 'Move up' ) }
						description={ __( 'Move up' ) }
						isDisabled={ rowStart <= 1 }
						onClick={ () => {
							onChange( {
								rowStart: rowStart - 1,
							} );
							moveToCell( columnStart, rowStart - 1 );
						} }
					/>
					<GridItemMover
						className="is-down-button"
						icon={ chevronDown }
						label={ __( 'Move down' ) }
						description={ __( 'Move down' ) }
						isDisabled={ rowCount && rowEnd >= rowCount }
						onClick={ () => {
							onChange( {
								rowStart: rowStart + 1,
							} );
							moveToCell( columnStart, rowStart + 1 );
						} }
					/>
				</div>
				<div className="block-editor-grid-item-mover__move-horizontal-button-container is-right">
					<GridItemMover
						icon={ isRTL() ? chevronLeft : chevronRight }
						label={ __( 'Move right' ) }
						description={ __( 'Move right' ) }
						isDisabled={ columnCount && columnEnd >= columnCount }
						onClick={ () => {
							onChange( {
								columnStart: columnStart + 1,
							} );
							moveToCell( columnStart + 1, rowStart );
						} }
					/>
				</div>
			</ToolbarGroup>
			{ ! hasViewportState && (
				<ToolbarGroup>
					<ToolbarButton
						onClick={ () => movePastSibling( siblingInFront! ) }
						disabled={ ! canMove || ! siblingInFront }
						accessibleWhenDisabled
					>
						{ __( 'Bring forward' ) }
					</ToolbarButton>
					<ToolbarButton
						onClick={ () => movePastSibling( siblingBehind! ) }
						disabled={ ! canMove || ! siblingBehind }
						accessibleWhenDisabled
					>
						{ __( 'Send backward' ) }
					</ToolbarButton>
				</ToolbarGroup>
			) }
		</BlockControls>
	);
}

export function GridItemMover( {
	className,
	icon,
	label,
	isDisabled,
	onClick,
	description,
}: GridItemMoverProps ) {
	const instanceId = useInstanceId( GridItemMover );
	const descriptionId = `block-editor-grid-item-mover-button__description-${ instanceId }`;
	return (
		<>
			<ToolbarButton
				className={ clsx(
					'block-editor-grid-item-mover-button',
					className
				) }
				icon={ icon }
				label={ label }
				aria-describedby={ descriptionId }
				// The button ignores a `null` click handler.
				onClick={ ( isDisabled ? null : onClick ) as typeof onClick }
				// A zero or missing count enables the button.
				disabled={ isDisabled as boolean }
				accessibleWhenDisabled
			/>
			<VisuallyHidden id={ descriptionId }>
				{ description }
			</VisuallyHidden>
		</>
	);
}
