import {
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
} from '@wordpress/components';
import { useMemo, useRef, useState } from '@wordpress/element';
import { __, _x } from '@wordpress/i18n';
import { DataViews } from '@wordpress/dataviews';
import type { View } from '@wordpress/dataviews';
import { Stack } from '@wordpress/ui';
import MediaSearch from '../media-tab/media-search';
import InserterNoResults from '../no-results';
import { getPatternCardFields } from '../block-patterns-tab/pattern-card';
import useEndlessList from '../block-patterns-tab/use-endless-list';
import type { BlockPattern } from '../../../store/types';
import type { PatternListProps } from '../types';

// How many patterns the list starts with, and how many more it takes each
// time its end comes close. A number that fills the rows of two, three or
// four columns.
const PATTERNS_PER_BATCH = 24;

type Density = 'comfortable' | 'balanced' | 'compact';

// The view has nothing of its own to change: the search and the density are
// controls of the explorer, and the source and the category are picked on its
// left.
const onChangeView = () => {};

// The previews stay in the modal, which covers the canvas they would be
// dragged onto.
const PATTERN_CARD_FIELDS = getPatternCardFields( {
	getCategory: () => undefined,
	isDraggable: false,
} );

/**
 * The content area of the patterns explorer: a row with the search and the
 * density of the grid, and under it the patterns of the selection, as one
 * DataViews view. The cards are the ones of the inserter's Patterns tab.
 */
function PatternList( {
	patterns,
	search,
	onChangeSearch,
	resetKey,
	onClickPattern,
}: PatternListProps ) {
	const panelRef = useRef< HTMLDivElement >( null );
	const [ density, setDensity ] = useState< Density >( 'balanced' );

	// The list is endless: it starts with the first patterns and takes more
	// as its end is scrolled close. It starts again whenever the selection
	// or the search changes.
	const visiblePatterns = useEndlessList(
		patterns,
		panelRef,
		PATTERNS_PER_BATCH,
		resetKey
	);

	const paginationInfo = useMemo(
		() => ( { totalItems: patterns.length, totalPages: 1 } ),
		[ patterns.length ]
	);

	// The previews take the size DataViews gives a grid by default, which
	// leaves three columns on a laptop.
	const layout = useMemo( () => ( { density } ), [ density ] );
	const defaultLayouts = useMemo(
		() => ( { grid: { layout } } ),
		[ layout ]
	);

	const view: View = useMemo(
		() => ( {
			type: 'grid',
			page: 1,
			perPage: Math.max( 1, visiblePatterns.length ),
			search,
			filters: [],
			fields: [],
			titleField: 'title',
			mediaField: 'preview',
			descriptionField: 'description',
			showTitle: true,
			showMedia: true,
			showDescription: true,
			layout,
		} ),
		[ visiblePatterns.length, search, layout ]
	);

	return (
		<div
			ref={ panelRef }
			className="block-editor-block-patterns-explorer__content"
		>
			<DataViews< BlockPattern >
				data={ visiblePatterns }
				fields={ PATTERN_CARD_FIELDS }
				view={ view }
				onChangeView={ onChangeView }
				paginationInfo={ paginationInfo }
				defaultLayouts={ defaultLayouts }
				getItemId={ ( pattern ) => pattern.name }
				onClickItem={ onClickPattern }
				empty={ <InserterNoResults /> }
			>
				<Stack
					direction="row"
					align="center"
					justify="space-between"
					gap="md"
					className="block-editor-block-patterns-explorer__header"
				>
					<div className="block-editor-block-patterns-explorer__search">
						<MediaSearch
							label={ __( 'Search patterns' ) }
							defaultValue={ search }
							onChange={ onChangeSearch }
						/>
					</div>
					{ /* The control DataViews has in its appearance settings, with the same three options. */ }
					<ToggleGroupControl
						hideLabelFromVision
						label={ __( 'Density' ) }
						value={ density }
						onChange={ ( value ) => setDensity( value as Density ) }
					>
						<ToggleGroupControlOption
							value="comfortable"
							label={ _x(
								'Comfortable',
								'Density option for DataView layout'
							) }
						/>
						<ToggleGroupControlOption
							value="balanced"
							label={ _x(
								'Balanced',
								'Density option for DataView layout'
							) }
						/>
						<ToggleGroupControlOption
							value="compact"
							label={ _x(
								'Compact',
								'Density option for DataView layout'
							) }
						/>
					</ToggleGroupControl>
				</Stack>
				<DataViews.Layout />
			</DataViews>
		</div>
	);
}

export default PatternList;
