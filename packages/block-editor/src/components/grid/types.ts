import type { CSSProperties, Ref } from 'react';
import type { Layout } from '../../layouts/types';
import type { AlignmentGuide } from './get-alignment-guides';
import type { GridItemBox, GridPlacement } from './free-placement';
import type { GridRect } from './utils';
import type { ManualGridDrop } from './use-manual-grid-drop-target';
import type { BlockStyleState, ChildLayoutBlockStyle } from '../../hooks/types';

/**
 * The position and size of a block within its grid, from `style.layout`.
 */
export interface GridItemLayout {
	columnStart?: number | null;
	rowStart?: number | null;
	columnSpan?: number;
	rowSpan?: number;
	/** Where a block placed freely in a manual grid is inside its cells. */
	box?: GridItemBox;
	[ key: string ]: unknown;
}

/**
 * Attributes of a grid item block, positioned by `style.layout`.
 */
export interface GridItemAttributes {
	style?: { layout?: GridItemLayout; [ key: string ]: unknown };
	[ key: string ]: unknown;
}

export interface GridItemDimensions {
	offsetWidth: number;
	offsetHeight: number;
	scrollWidth: number;
	scrollHeight: number;
}

/**
 * The area of a grid a `GridRect` covers. Spans take precedence over ends.
 */
export interface GridRectOptions {
	columnStart?: number | null;
	rowStart?: number | null;
	columnEnd?: number;
	rowEnd?: number;
	columnSpan?: number;
	rowSpan?: number;
}

/**
 * The start and end position in pixels of a grid track.
 */
export interface GridTrack {
	start: number;
	end: number;
}

/**
 * A rectangle in pixels, relative to a grid's content box.
 */
export interface GridPixelRect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

/**
 * The size, color and template of a grid.
 */
export interface GridInfo {
	numColumns: number;
	numRows: number;
	numItems: number;
	currentColor: string;
	style: CSSProperties;
}

/**
 * The sides a grid item can be resized from.
 */
export interface GridItemResizerSides {
	top: boolean;
	bottom: boolean;
	left: boolean;
	right: boolean;
}

export interface GridItemResizerProps {
	/** Client ID of the grid item block. */
	clientId: string;
	/** Bounds the resizer cannot exceed. */
	bounds?: 'window' | 'parent' | HTMLElement;
	/** Called with the new position and size of the grid item. */
	onChange: ( layout: GridItemLayout ) => void;
	/** Layout of the grid block. */
	parentLayout: Layout;
	/** Rotation of the grid item in degrees, which the handles follow. */
	angle?: number;
}

export interface GridItemResizerInnerProps extends Omit<
	GridItemResizerProps,
	'parentLayout'
> {
	blockElement: HTMLElement;
	rootBlockElement: HTMLElement;
	isManualGrid?: boolean;
	angle: number;
	collapseEmptyColumnGaps?: boolean;
}

export interface GridItemMoversProps {
	/** Style attributes of the grid item. */
	style?: ChildLayoutBlockStyle;
	/** Selected style state of the grid item. */
	selectedState?: BlockStyleState;
	/** Whether responsive editing is enabled. */
	isResponsiveEditing?: boolean;
	/** Layout of the grid block. */
	parentLayout?: Layout;
	/** Called with the new position of the grid item. */
	onChange: ( layout: GridItemLayout ) => void;
	/** Client ID of the grid block. */
	gridClientId: string;
	/** Client ID of the grid item block. */
	blockClientId: string;
}

export interface GridItemMoverProps {
	className?: string;
	icon: React.JSX.Element;
	label: string;
	isDisabled?: boolean | 0 | null;
	onClick: () => void;
	description: string;
}

export interface GridVisualizerProps {
	/** Client ID of the grid block. */
	clientId: string;
	/** Ref to the element holding the grid cells. */
	contentRef?: Ref< HTMLDivElement >;
	/** Layout of the grid block. */
	parentLayout?: Layout;
	/** Client ID of a selected child that is itself a grid. */
	childGridClientId?: string;
}

export interface GridVisualizerGridProps {
	gridClientId: string;
	gridElement: Element;
	isManualGrid?: boolean;
	childGridClientId?: string;
}

export interface GridVisualizerCellProps {
	/** The color of the cell's lines. */
	color: string;
	/** The cell's column. */
	column?: number;
	/** The cell's row. */
	row?: number;
}

/**
 * The selectors that tell whether a grid can take blocks dragged from an
 * inserter.
 */
export interface InserterBlockSelectors {
	canInsertBlockType: ( blockName: string, rootClientId: string ) => boolean;
}

/**
 * A block in a grid, other than the dragged one, as measured in the canvas.
 */
export interface GridSibling {
	/** Client ID of the block. */
	clientId: string;
	/** The block's position in pixels. */
	pixelRect: GridPixelRect;
	/** The cells the block covers. */
	rect: GridRect;
}

/**
 * A grid's tracks and blocks, measured in the canvas when a drag starts.
 * Nothing in the grid moves until the drop.
 */
export interface GridItemMeasurements {
	/** Column tracks. */
	columnTracks: GridTrack[];
	/** Row tracks. */
	rowTracks: GridTrack[];
	/** The blocks in the grid, other than the dragged one. */
	siblings: GridSibling[];
	/**
	 * The dragged block, unrotated, with its rotation in degrees, or null when
	 * it isn't in the grid.
	 */
	src: { pixelRect: GridPixelRect; rect: GridRect; angle: number } | null;
	/** Whether the grid's cells have a fixed size. */
	hasFixedCells: boolean;
}

/**
 * What a manual grid shows while blocks are dragged over it.
 */
export interface GridDropPreview {
	/** The cells each dragged block would land in. */
	items: GridDropPlacement[];
	/** The cells where the landing blocks would cover other blocks. */
	overlaps: GridRect[];
	/** The alignment guides for where the first block would land. */
	guides: AlignmentGuide[];
	/**
	 * Exactly where a block placed freely would land, with its rotation, in
	 * pixels relative to the grid's content box, or null when blocks land by
	 * their cells.
	 */
	landing: GridPixelRect | null;
}

/**
 * Where a drag over a manual grid would drop.
 */
export interface GridDropTarget {
	/** Where the dragged blocks land by their cells, or null for blocks from an inserter. */
	drop: ManualGridDrop | null;
	/** Whether the blocks are dragged from an inserter, not in the canvas. */
	isInserterDrag: boolean;
	/** The cells the first block would land in. */
	landing: GridRect;
	/** The first block's exact place when it is placed freely, or null. */
	placement: GridPlacement | null;
}

/**
 * A move of a drag over a manual grid's drop zone, with what the drag's data
 * said when it happened.
 */
export interface GridDropZoneMove {
	clientX: number;
	clientY: number;
	/** Whether Shift was held, to snap a block placed freely. */
	shiftKey: boolean;
	/** Whether the drag is of blocks from an inserter that the grid allows. */
	isInserterDrag: boolean;
}

/**
 * A dragged block's data for committing a drop.
 */
export interface GridDropBlock {
	clientId: string;
	attributes: Record< string, unknown >;
	selectedState: BlockStyleState | undefined;
}

export interface GridDropPlacement {
	clientId: string;
	rect: GridRect;
	/**
	 * The block's layout when it is placed freely in its cells. Defaults to
	 * the cells' position and spans.
	 */
	layout?: GridItemLayout;
}

export interface AutoGridVisualizerProps {
	gridInfo: GridInfo;
	childGridRect: GridRect | null;
}

export interface ManualGridVisualizerProps {
	gridClientId: string;
	gridElement: Element;
	gridInfo: GridInfo;
	/** Whether blocks are being dragged. */
	isDragging: boolean;
	/** Whether a dragged block can land in the grid. */
	isDroppingAllowed: boolean;
}

export interface GridCellTilesOptions {
	/** Client ID of the grid block. */
	gridClientId: string;
	/** The grid element in the canvas. */
	gridElement: Element;
	/** Grid info, from `getGridInfo`. */
	gridInfo: GridInfo;
	/** Whether the cells are shown. */
	isShown: boolean;
}
