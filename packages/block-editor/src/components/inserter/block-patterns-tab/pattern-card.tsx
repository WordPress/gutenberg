import { useMemo } from '@wordpress/element';
import { __, _x } from '@wordpress/i18n';
import { cloneBlock } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import type { Field } from '@wordpress/dataviews';
import { symbol } from '@wordpress/icons';
import { Icon, Stack, Tooltip, VisuallyHidden } from '@wordpress/ui';
import BlockPreview from '../../block-preview';
import InserterDraggableBlocks from '../../inserter-draggable-blocks';
import { INSERTER_PATTERN_TYPES, INSERTER_SYNC_TYPES } from './utils';
import type { BlockPattern } from '../../../store/types';

/**
 * The inserted blocks keep only the category their pattern is listed under in
 * their metadata, as the list of a category did before: pattern shuffling
 * reads it to stay within the category the pattern was picked from.
 *
 * @param blocks   The blocks of the pattern.
 * @param category The name of the category the pattern is listed under.
 * @return The blocks to insert.
 */
export function getBlocksForCategory(
	blocks: Block[] | undefined,
	category: string | undefined
) {
	if ( ! category ) {
		return blocks ?? [];
	}
	return ( blocks ?? [] ).map( ( block ) => {
		const clonedBlock = cloneBlock( block );
		const metadata = clonedBlock.attributes.metadata as
			{ categories?: string[] } | undefined;
		if ( metadata?.categories?.includes( category ) ) {
			metadata.categories = [ category ];
		}
		return clonedBlock;
	} );
}

function PatternPreview( {
	pattern,
	category,
	isDraggable,
	showTitleAsTooltip,
}: {
	pattern: BlockPattern;
	category?: string;
	isDraggable: boolean;
	showTitleAsTooltip?: boolean;
} ) {
	const draggedBlocks = useMemo(
		() => getBlocksForCategory( pattern.blocks, category ),
		[ pattern.blocks, category ]
	);

	// The card's media area is the click-to-insert target (a DataViews click
	// wrapper); the preview inside it is what gets dragged onto the canvas.
	return (
		<InserterDraggableBlocks
			isEnabled={ isDraggable }
			blocks={ draggedBlocks }
			pattern={ pattern }
		>
			{ ( { draggable, onDragStart, onDragEnd } ) => {
				const preview = (
					<div
						className="block-editor-inserter__patterns-grid__preview"
						draggable={ draggable }
						onDragStart={ onDragStart }
						onDragEnd={ onDragEnd }
					>
						<BlockPreview.Async
							placeholder={
								<div className="block-editor-inserter__patterns-grid__placeholder" />
							}
						>
							<BlockPreview
								blocks={ pattern.blocks }
								// The pattern registry leaves the width untyped.
								viewportWidth={
									pattern.viewportWidth as number | undefined
								}
							/>
						</BlockPreview.Async>
					</div>
				);
				if ( ! showTitleAsTooltip ) {
					return preview;
				}
				// Where the name is not under the preview, pointing at the
				// preview shows it, as in the list this grid replaces.
				return (
					<Tooltip.Root>
						<Tooltip.Trigger render={ preview } />
						<Tooltip.Popup>
							{ pattern.title ?? pattern.name }
						</Tooltip.Popup>
					</Tooltip.Root>
				);
			} }
		</InserterDraggableBlocks>
	);
}

/**
 * The name of a pattern, shown under its preview. A synced pattern of the
 * site has the synced icon before its name, as in the list this grid
 * replaces.
 */
function PatternTitle( { pattern }: { pattern: BlockPattern } ) {
	const isSynced =
		pattern.type === INSERTER_PATTERN_TYPES.user && ! pattern.syncStatus;
	return (
		<Stack
			direction="row"
			align="center"
			gap="sm"
			className="block-editor-inserter__patterns-grid__title"
		>
			{ isSynced && (
				<Icon
					icon={ symbol }
					className="block-editor-inserter__patterns-grid__synced-icon"
				/>
			) }
			<span className="block-editor-inserter__patterns-grid__title-text">
				{ pattern.title ?? pattern.name }
			</span>
		</Stack>
	);
}

/**
 * The fields that make the card of a pattern in a DataViews grid: its preview,
 * its name and its description. The inserter's Patterns tab and the patterns
 * explorer show the same card.
 *
 * @param options
 * @param options.getCategory        Returns the name of the category a pattern
 *                                   is listed under, which its blocks keep
 *                                   when they are dragged onto the canvas.
 * @param options.isDraggable        Whether the preview can be dragged onto
 *                                   the canvas.
 * @param options.showTitleAsTooltip Whether pointing at the preview shows the
 *                                   name of the pattern, for a view that
 *                                   leaves the name out of the card.
 * @return The fields.
 */
export function getPatternCardFields( {
	getCategory,
	isDraggable,
	showTitleAsTooltip = false,
}: {
	getCategory: ( pattern: BlockPattern ) => string | undefined;
	isDraggable: boolean;
	showTitleAsTooltip?: boolean;
} ): Field< BlockPattern >[] {
	return [
		{
			id: 'preview',
			label: __( 'Preview' ),
			type: 'media',
			render: ( { item } ) => (
				<PatternPreview
					pattern={ item }
					category={ getCategory( item ) }
					isDraggable={ isDraggable }
					showTitleAsTooltip={ showTitleAsTooltip }
				/>
			),
			enableSorting: false,
		},
		{
			// The name of the card, shown under the preview where the view
			// shows titles.
			id: 'title',
			label: __( 'Title' ),
			type: 'text',
			getValue: ( { item } ) => item.title ?? item.name,
			render: ( { item } ) => <PatternTitle pattern={ item } />,
			enableSorting: false,
			enableGlobalSearch: false,
			filterBy: false,
		},
		{
			// Kept for screen readers only, as in the list this grid
			// replaces: it is in the card, but not on screen.
			id: 'description',
			label: __( 'Description' ),
			type: 'text',
			getValue: ( { item } ) => item.description ?? '',
			render: ( { item } ) =>
				item.description ? (
					<VisuallyHidden>{ item.description }</VisuallyHidden>
				) : null,
			enableSorting: false,
			enableGlobalSearch: false,
			filterBy: false,
		},
	];
}

/**
 * The field that filters the patterns by whether they are synced. It is a
 * primary filter: its chip is always shown, so no filter toggle is needed.
 * The filtering itself is done by whoever lists the patterns.
 *
 * @param isAvailable Whether the filter is offered. Only the patterns made on
 *                    the site can be synced, so it has no use elsewhere.
 * @return The field.
 */
export function getPatternTypeField(
	isAvailable: boolean
): Field< BlockPattern > {
	return {
		id: 'syncStatus',
		label: _x( 'Type', 'patterns' ),
		type: 'text',
		getValue: ( { item } ) => item.syncStatus ?? '',
		elements: [
			{
				value: INSERTER_SYNC_TYPES.full,
				label: _x( 'Synced', 'patterns' ),
			},
			{
				value: INSERTER_SYNC_TYPES.unsynced,
				label: _x( 'Not synced', 'patterns' ),
			},
		],
		filterBy: isAvailable
			? { operators: [ 'is' ], isPrimary: true }
			: false,
		enableSorting: false,
		enableGlobalSearch: false,
	};
}
