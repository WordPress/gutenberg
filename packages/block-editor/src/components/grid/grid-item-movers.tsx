import clsx from 'clsx';
import { __, isRTL, sprintf } from '@wordpress/i18n';
import { ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { VisuallyHidden } from '@wordpress/ui';
import {
	chevronLeft,
	chevronUp,
	chevronDown,
	chevronRight,
} from '@wordpress/icons';
import { useDispatch } from '@wordpress/data';
import { useInstanceId } from '@wordpress/compose';
import { useContext, useEffect } from '@wordpress/element';
import { displayShortcut, shortcutAriaLabel } from '@wordpress/keycodes';
import BlockControls from '../block-controls';
import { useGetNumberOfBlocksBeforeCell } from './use-get-number-of-blocks-before-cell';
import { store as blockEditorStore } from '../../store';
import {
	DEFAULT_BLOCK_STYLE_STATE,
	getStyleForState,
	hasViewportBlockStyleState,
} from '../../hooks/block-style-state';
import { isPlainObject } from '../../utils/object';
import type { ChildLayoutBlockStyle } from '../../hooks/types';
import type { GridItemMoverProps, GridItemMoversProps } from './types';
import { GridMoverContext } from './mover-context';
import type { GridMoveDirection } from './mover-context';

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
	const gridMovers = useContext( GridMoverContext );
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
	function moveToCell( column: number, row: number ) {
		// Block order is shared by all viewports.
		if ( hasViewportState ) {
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

	function move( direction: GridMoveDirection ) {
		let logicalDirection = direction;
		if ( isRTL() && ( direction === 'left' || direction === 'right' ) ) {
			logicalDirection = direction === 'left' ? 'right' : 'left';
		}
		if (
			( logicalDirection === 'left' && columnStart <= 1 ) ||
			( logicalDirection === 'right' &&
				columnCount &&
				columnEnd >= columnCount ) ||
			( logicalDirection === 'up' && rowStart <= 1 ) ||
			( logicalDirection === 'down' && rowCount && rowEnd >= rowCount )
		) {
			return false;
		}
		const column =
			columnStart +
			Number( logicalDirection === 'right' ) -
			Number( logicalDirection === 'left' );
		const row =
			rowStart +
			Number( logicalDirection === 'down' ) -
			Number( logicalDirection === 'up' );
		onChange(
			column !== columnStart ? { columnStart: column } : { rowStart: row }
		);
		moveToCell( column, row );
		return true;
	}

	useEffect( () => {
		if ( ! gridMovers ) {
			return;
		}
		gridMovers.set( blockClientId, move );
		return () => {
			gridMovers.delete( blockClientId );
		};
	} );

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
						label={
							isRTL() ? __( 'Move right' ) : __( 'Move left' )
						}
						description={
							isRTL() ? __( 'Move right' ) : __( 'Move left' )
						}
						shortcut={ isRTL() ? 'u' : 'r' }
						isDisabled={ columnStart <= 1 }
						onClick={ () => move( isRTL() ? 'right' : 'left' ) }
					/>
				</div>
				<div className="block-editor-grid-item-mover__move-vertical-button-container">
					<GridItemMover
						className="is-up-button"
						icon={ chevronUp }
						label={ __( 'Move up' ) }
						description={ __( 'Move up' ) }
						shortcut="t"
						isDisabled={ rowStart <= 1 }
						onClick={ () => move( 'up' ) }
					/>
					<GridItemMover
						className="is-down-button"
						icon={ chevronDown }
						label={ __( 'Move down' ) }
						description={ __( 'Move down' ) }
						shortcut="y"
						isDisabled={ rowCount && rowEnd >= rowCount }
						onClick={ () => move( 'down' ) }
					/>
				</div>
				<div className="block-editor-grid-item-mover__move-horizontal-button-container is-right">
					<GridItemMover
						icon={ isRTL() ? chevronLeft : chevronRight }
						label={
							isRTL() ? __( 'Move left' ) : __( 'Move right' )
						}
						description={
							isRTL() ? __( 'Move left' ) : __( 'Move right' )
						}
						shortcut={ isRTL() ? 'r' : 'u' }
						isDisabled={ columnCount && columnEnd >= columnCount }
						onClick={ () => move( isRTL() ? 'left' : 'right' ) }
					/>
				</div>
			</ToolbarGroup>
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
	shortcut,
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
				shortcut={
					shortcut ? displayShortcut.secondary( shortcut ) : undefined
				}
			/>
			<VisuallyHidden id={ descriptionId }>
				{ shortcut
					? sprintf(
							// translators: 1: Description of the block movement. 2: Keyboard shortcut.
							__( '%1$s (%2$s)' ),
							description,
							shortcutAriaLabel.secondary( shortcut )
						)
					: description }
			</VisuallyHidden>
		</>
	);
}
