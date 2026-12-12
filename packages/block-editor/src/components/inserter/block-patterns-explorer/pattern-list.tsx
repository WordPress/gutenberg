import { useEffect, useMemo, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { DataViews } from '@wordpress/dataviews';
import type { Field } from '@wordpress/dataviews';
import { Stack } from '@wordpress/ui';
import MediaSearch from '../media-tab/media-search';
import InserterNoResults from '../no-results';
import {
	getPatternCardFields,
	getPatternTypeField,
} from '../block-patterns-tab/pattern-card';
import type { BlockPattern } from '../../../store/types';
import type { PatternListProps } from '../types';

// The previews stay in the modal, which covers the canvas they would be
// dragged onto.
const PATTERN_CARD_FIELDS = getPatternCardFields( {
	getCategory: () => undefined,
	isDraggable: false,
} );

const DEFAULT_LAYOUTS = { grid: {} };

/**
 * The content area of the patterns explorer, as one DataViews view laid out
 * the way DataViews lays itself out: a row with the search and the size of
 * the previews, a row with the filter for synced patterns, the patterns of the
 * selection, and the pages at the bottom. The cards are the ones of the
 * inserter's Patterns tab.
 */
function PatternList( {
	patterns,
	view,
	onChangeView,
	onChangeSearch,
	hasTypes,
	onClickPattern,
}: PatternListProps ) {
	const panelRef = useRef< HTMLDivElement >( null );

	// The patterns come in pages, which DataViews moves between. The page is
	// kept within the pages there are, since a search or a filter can leave
	// fewer of them.
	const totalItems = patterns.length;
	const perPage = view.perPage ?? totalItems;
	const totalPages = Math.max( 1, Math.ceil( totalItems / perPage ) );
	const page = Math.min( view.page ?? 1, totalPages );
	const pagePatterns = useMemo(
		() => patterns.slice( ( page - 1 ) * perPage, page * perPage ),
		[ patterns, page, perPage ]
	);

	const paginationInfo = useMemo(
		() => ( { totalItems, totalPages } ),
		[ totalItems, totalPages ]
	);

	const fields: Field< BlockPattern >[] = useMemo(
		() => [ ...PATTERN_CARD_FIELDS, getPatternTypeField( hasTypes ) ],
		[ hasTypes ]
	);

	// Another page, or other patterns, start from the top of the list.
	// `scrollTo` is guarded because jsdom leaves it undefined.
	useEffect( () => {
		panelRef.current
			?.querySelector( '.dataviews-layout__container' )
			?.scrollTo?.( 0, 0 );
	}, [ patterns, page ] );

	return (
		<div
			ref={ panelRef }
			className="block-editor-block-patterns-explorer__content"
		>
			<DataViews< BlockPattern >
				data={ pagePatterns }
				fields={ fields }
				view={ view }
				onChangeView={ onChangeView }
				paginationInfo={ paginationInfo }
				defaultLayouts={ DEFAULT_LAYOUTS }
				getItemId={ ( pattern ) => pattern.name }
				onClickItem={ onClickPattern }
				empty={ <InserterNoResults /> }
			>
				{ /* The controls start at the top of the row, level with the select for the source on the left. */ }
				<Stack
					direction="row"
					align="flex-start"
					justify="space-between"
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
					{ /* The sizes DataViews has in its appearance settings, by name and without the button of those settings. */ }
					<DataViews.PreviewSizePicker
						variant="toggle-group"
						hideLabelFromVision
					/>
				</Stack>
				{ /* The row DataViews gives its filters. The chip resets from its own menu, and the search is not DataViews' to reset. */ }
				{ hasTypes && (
					<DataViews.Filters
						className="dataviews-filters__container"
						showReset={ false }
					/>
				) }
				<DataViews.Layout />
				<DataViews.Footer />
			</DataViews>
		</div>
	);
}

export default PatternList;
