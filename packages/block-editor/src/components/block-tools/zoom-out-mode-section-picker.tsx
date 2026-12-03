/**
 * The "Add a section" picker that opens in place from the button between
 * sections in zoom out, in place of the inserter sidebar. It shows the
 * patterns allowed there as a row of cards to scroll through, one pattern
 * category at a time, then a blank section, with a way to the patterns tab
 * of the inserter for browsing and searching everything.
 *
 * Behind the "Inline section picker" experiment.
 */
import type { Block } from '@wordpress/blocks';
import { createBlock } from '@wordpress/blocks';
import { Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import {
	useCallback,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _x, isRTL } from '@wordpress/i18n';
import {
	arrowRight,
	chevronLeft,
	chevronRight,
	close as closeIcon,
	Icon,
	plus,
} from '@wordpress/icons';
import BlockPreview from '../block-preview';
import usePatternsState from '../inserter/hooks/use-patterns-state';
import { usePatternCategories } from '../inserter/block-patterns-tab/use-pattern-categories';
import {
	allPatternsCategory,
	sitePatternsCategory,
	starterPatternsCategory,
	INSERTER_PATTERN_TYPES,
} from '../inserter/block-patterns-tab/utils';
import { store as blockEditorStore } from '../../store';
import type { BlockPattern } from '../../store/types';
import type { PatternCategory } from '../inserter/types';

// Previews are expensive, so the row stops here and "View all" has the rest.
const MAX_CARDS = 24;

export interface ZoomOutModeSectionPickerProps {
	/** The section root, where the section goes. */
	rootClientId: string | null | undefined;
	/** Index among the section root's blocks. */
	insertionIndex: number;
	/** Called to close without adding. */
	onClose: () => void;
	/** Called to open the inserter's patterns tab instead. */
	onViewAll: () => void;
}

/**
 * Whether a pattern belongs in a category, as the inserter's patterns tab
 * decides it.
 *
 * @param pattern             The pattern.
 * @param categoryName        The category.
 * @param availableCategories The categories that have patterns.
 * @return Whether it belongs.
 */
function isInCategory(
	pattern: BlockPattern,
	categoryName: string,
	availableCategories: PatternCategory[]
): boolean {
	if ( categoryName === allPatternsCategory.name ) {
		return true;
	}
	if ( categoryName === sitePatternsCategory.name ) {
		return pattern.type === INSERTER_PATTERN_TYPES.user;
	}
	if ( categoryName === 'uncategorized' ) {
		return (
			! pattern.categories ||
			! pattern.categories.some( ( name ) =>
				availableCategories.some( ( c ) => c.name === name )
			)
		);
	}
	return !! pattern.categories?.includes( categoryName );
}

function SectionCard( {
	pattern,
	onPick,
}: {
	pattern: BlockPattern;
	onPick: ( pattern: BlockPattern ) => void;
} ) {
	const { blocks, viewportWidth } = pattern as BlockPattern & {
		blocks?: Block[];
		viewportWidth?: number;
	};

	return (
		<li className="block-editor-zoom-out-section-picker__card">
			<button
				type="button"
				className="block-editor-zoom-out-section-picker__card-button"
				onClick={ () => onPick( pattern ) }
			>
				<span
					className="block-editor-zoom-out-section-picker__card-preview"
					aria-hidden
				>
					<BlockPreview.Async>
						<BlockPreview
							blocks={ blocks ?? [] }
							viewportWidth={ viewportWidth }
						/>
					</BlockPreview.Async>
				</span>
				<span className="block-editor-zoom-out-section-picker__card-title">
					{ pattern.title }
				</span>
			</button>
		</li>
	);
}

/**
 * A row of cards that scrolls sideways, a card at a time with the arrows, or
 * freely with a trackpad.
 *
 * @param props            Component props.
 * @param props.patterns   The patterns to show.
 * @param props.onPick     Called with the picked pattern.
 * @param props.labelledBy ID of the row's label.
 * @return The row.
 */
function SectionCarousel( {
	patterns,
	onPick,
	labelledBy,
}: {
	patterns: BlockPattern[];
	onPick: ( pattern: BlockPattern ) => void;
	labelledBy: string;
} ) {
	const trackRef = useRef< HTMLUListElement >( null );
	const [ edges, setEdges ] = useState( { atStart: true, atEnd: false } );
	const rtl = isRTL();

	const measure = useCallback( () => {
		const track = trackRef.current;
		if ( ! track ) {
			return;
		}
		// Negative when right to left.
		const scrolled = Math.abs( track.scrollLeft );
		setEdges( {
			atStart: scrolled <= 1,
			atEnd: scrolled + track.clientWidth >= track.scrollWidth - 1,
		} );
	}, [] );

	useEffect( () => {
		const track = trackRef.current;
		if ( ! track ) {
			return undefined;
		}
		track.scrollLeft = 0;
		const observer = new window.ResizeObserver( measure );
		observer.observe( track );
		return () => observer.disconnect();
	}, [ measure, patterns ] );

	// To the start of the next card along, or the one before.
	const step = ( direction: 1 | -1 ) => {
		const track = trackRef.current;
		if ( ! track ) {
			return;
		}
		const bounds = track.getBoundingClientRect();
		const offsets = Array.from( track.children ).map( ( card ) => {
			const rect = card.getBoundingClientRect();
			return rtl ? bounds.right - rect.right : rect.left - bounds.left;
		} );
		const offset =
			direction > 0
				? offsets.find( ( value ) => value > 1 )
				: offsets.filter( ( value ) => value < -1 ).pop();
		if ( offset === undefined ) {
			return;
		}
		const reduceMotion = window.matchMedia(
			'(prefers-reduced-motion: reduce)'
		).matches;
		track.scrollBy( {
			behavior: reduceMotion ? 'auto' : 'smooth',
			left: rtl ? -offset : offset,
		} );
	};

	return (
		<div className="block-editor-zoom-out-section-picker__carousel">
			<ul
				aria-labelledby={ labelledBy }
				className="block-editor-zoom-out-section-picker__track"
				onScroll={ measure }
				ref={ trackRef }
			>
				{ patterns.map( ( pattern ) => (
					<SectionCard
						key={ pattern.name }
						onPick={ onPick }
						pattern={ pattern }
					/>
				) ) }
			</ul>
			{ ! ( edges.atStart && edges.atEnd ) && (
				<div className="block-editor-zoom-out-section-picker__arrows">
					<Button
						accessibleWhenDisabled
						disabled={ edges.atStart }
						icon={ rtl ? chevronRight : chevronLeft }
						label={ __( 'Previous patterns' ) }
						onClick={ () => step( -1 ) }
						size="compact"
					/>
					<Button
						accessibleWhenDisabled
						disabled={ edges.atEnd }
						icon={ rtl ? chevronLeft : chevronRight }
						label={ __( 'More patterns' ) }
						onClick={ () => step( 1 ) }
						size="compact"
					/>
				</div>
			) }
		</div>
	);
}

export default function ZoomOutModeSectionPicker( {
	rootClientId,
	insertionIndex,
	onClose,
	onViewAll,
}: ZoomOutModeSectionPickerProps ) {
	const { insertBlocks } = useDispatch( blockEditorStore );
	const [ categoryName, setCategoryName ] = useState< string >(
		allPatternsCategory.name
	);
	const headingId = `block-editor-zoom-out-section-picker-${ useId() }`;

	const onInsert = useCallback(
		(
			blocks: Block[],
			patternName?: string,
			_isQuick?: boolean,
			destinationRootClientId?: string | null
		) => {
			insertBlocks(
				blocks,
				insertionIndex,
				destinationRootClientId ?? rootClientId,
				true,
				0,
				patternName ? { patternName } : undefined
			);
			onClose();
		},
		[ insertBlocks, insertionIndex, rootClientId, onClose ]
	);

	const [ patterns, , onClickPattern ] = usePatternsState(
		onInsert,
		rootClientId,
		categoryName
	);

	const populatedCategories = usePatternCategories( rootClientId );
	// Whole-page starter content isn't a section.
	const categories = useMemo(
		() =>
			populatedCategories.filter(
				( category ) => category.name !== starterPatternsCategory.name
			),
		[ populatedCategories ]
	);

	const shownPatterns = useMemo(
		() =>
			patterns
				.filter( ( pattern ) =>
					isInCategory( pattern, categoryName, categories )
				)
				.slice( 0, MAX_CARDS ),
		[ patterns, categoryName, categories ]
	);

	const pickPattern = ( pattern: BlockPattern ) =>
		onClickPattern(
			pattern,
			( pattern as BlockPattern & { blocks?: Block[] } ).blocks
		);

	const startBlank = () => {
		const section = createBlock(
			'core/group',
			{ align: 'full', layout: { type: 'constrained' } },
			[ createBlock( 'core/paragraph' ) ]
		);
		insertBlocks( [ section ], insertionIndex, rootClientId );
		onClose();
	};

	return (
		<div
			aria-labelledby={ headingId }
			className="block-editor-zoom-out-section-picker"
			role="region"
		>
			<div className="block-editor-zoom-out-section-picker__header">
				<h2
					className="block-editor-zoom-out-section-picker__title"
					id={ headingId }
				>
					{ __( 'Add a section' ) }
				</h2>
				<div className="block-editor-zoom-out-section-picker__actions">
					<Button
						__next40pxDefaultSize
						icon={ arrowRight }
						iconPosition="right"
						onClick={ onViewAll }
						variant="primary"
					>
						{ __( 'View all patterns' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						icon={ closeIcon }
						label={ __( 'Close' ) }
						onClick={ onClose }
					/>
				</div>
			</div>
			{ categories.length > 1 && (
				<div
					aria-label={ __( 'Pattern categories' ) }
					className="block-editor-zoom-out-section-picker__categories"
					role="group"
				>
					{ categories.map( ( category ) => (
						<Button
							className="block-editor-zoom-out-section-picker__category"
							isPressed={ category.name === categoryName }
							key={ category.name }
							onClick={ () => setCategoryName( category.name ) }
							size="compact"
						>
							{ category.label }
						</Button>
					) ) }
				</div>
			) }
			{ shownPatterns.length > 0 ? (
				<SectionCarousel
					labelledBy={ headingId }
					onPick={ pickPattern }
					patterns={ shownPatterns }
				/>
			) : (
				<p className="block-editor-zoom-out-section-picker__empty">
					{ _x(
						'No patterns to add here.',
						'inline section picker'
					) }
				</p>
			) }
			<button
				className="block-editor-zoom-out-section-picker__blank"
				onClick={ startBlank }
				type="button"
			>
				<Icon
					className="block-editor-zoom-out-section-picker__blank-icon"
					icon={ plus }
					size={ 20 }
				/>
				<span className="block-editor-zoom-out-section-picker__blank-label">
					{ __( 'Start blank' ) }
				</span>
				<span className="block-editor-zoom-out-section-picker__blank-description">
					{ __( 'An empty section to build however you like' ) }
				</span>
			</button>
		</div>
	);
}
