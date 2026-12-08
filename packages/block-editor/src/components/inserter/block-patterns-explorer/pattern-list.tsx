import { useMemo, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { DataViews } from '@wordpress/dataviews';
import type { Field, View } from '@wordpress/dataviews';
import { Stack } from '@wordpress/ui';
import MediaSearch from '../media-tab/media-search';
import InserterNoResults from '../no-results';
import {
	getPatternCardFields,
	getPatternTypeField,
} from '../block-patterns-tab/pattern-card';
import useEndlessList from '../block-patterns-tab/use-endless-list';
import type { BlockPattern } from '../../../store/types';
import type { PatternListProps } from '../types';

// The previews stay in the modal, which covers the canvas they would be
// dragged onto.
const PATTERN_CARD_FIELDS = getPatternCardFields( {
	getCategory: () => undefined,
	isDraggable: false,
} );

// How many patterns the list starts with, and how many more it takes each
// time its end comes close. A number that fills the rows of two, three or
// four columns.
const PATTERNS_PER_BATCH = 24;

const DEFAULT_LAYOUTS = { grid: {} };

/**
 * The content area of the patterns explorer, as one DataViews view: a row
 * with the search, the filter for synced patterns and the size of the
 * previews, and under it the patterns of the selection. The cards are the ones
 * of the inserter's Patterns tab.
 */
function PatternList( {
	patterns,
	view,
	onChangeView,
	onChangeSearch,
	hasTypes,
	resetKey,
	onClickPattern,
}: PatternListProps ) {
	const panelRef = useRef< HTMLDivElement >( null );

	// The list is endless: it starts with the first patterns and takes more
	// as its end is scrolled close, as in the inserter's Patterns tab. It
	// starts again whenever what is listed changes.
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

	// What the list is given is all it shows, as a single page.
	const listView: View = useMemo(
		() => ( {
			...view,
			page: 1,
			perPage: Math.max( 1, visiblePatterns.length ),
		} ),
		[ view, visiblePatterns.length ]
	);

	const fields: Field< BlockPattern >[] = useMemo(
		() => [ ...PATTERN_CARD_FIELDS, getPatternTypeField( hasTypes ) ],
		[ hasTypes ]
	);

	return (
		<div
			ref={ panelRef }
			className="block-editor-block-patterns-explorer__content"
		>
			<DataViews< BlockPattern >
				data={ visiblePatterns }
				fields={ fields }
				view={ listView }
				onChangeView={ onChangeView }
				paginationInfo={ paginationInfo }
				defaultLayouts={ DEFAULT_LAYOUTS }
				getItemId={ ( pattern ) => pattern.name }
				onClickItem={ onClickPattern }
				empty={ <InserterNoResults /> }
			>
				<Stack
					direction="row"
					align="center"
					gap="md"
					className="block-editor-block-patterns-explorer__header"
				>
					<div className="block-editor-block-patterns-explorer__search">
						<MediaSearch
							label={ __( 'Search patterns' ) }
							defaultValue={ view.search ?? '' }
							onChange={ onChangeSearch }
						/>
					</div>
					{ /* The chip of the filter. It resets from its own menu. */ }
					{ hasTypes && <DataViews.Filters showReset={ false } /> }
					{ /* The control DataViews has in its appearance settings, shown here without their button. */ }
					<div className="block-editor-block-patterns-explorer__preview-size">
						<DataViews.PreviewSizePicker />
					</div>
				</Stack>
				<DataViews.Layout />
			</DataViews>
		</div>
	);
}

export default PatternList;
