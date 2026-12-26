import clsx from 'clsx';
import { useState, useEffect } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Button as WCButton, SearchControl } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import InserterSearchResults from './search-results';
import useInsertionPoint from './hooks/use-insertion-point';
import useBlockTypesState from './hooks/use-block-types-state';
import PatternsModal from './patterns-modal';
import { store as blockEditorStore } from '../../store';
import type { QuickInserterProps } from './types';

const SEARCH_THRESHOLD = 6;
const SHOWN_BLOCK_TYPES = 6;
const SHOWN_BLOCK_PATTERNS = 2;
const SHOWN_PATTERNS_ONLY = 4;

export default function QuickInserter( {
	onSelect,
	rootClientId,
	clientId,
	isAppender,
	selectBlockOnInsert,
	hasSearch = true,
	onlyPatterns = false,
}: QuickInserterProps ) {
	const [ filterValue, setFilterValue ] = useState( '' );
	const [ isPatternsModalOpen, setIsPatternsModalOpen ] = useState( false );
	const [ destinationRootClientId, onInsertBlocks ] = useInsertionPoint( {
		onSelect,
		rootClientId,
		clientId,
		isAppender,
		selectBlockOnInsert,
	} );
	const [ blockTypes ] = useBlockTypesState(
		destinationRootClientId,
		onInsertBlocks,
		true
	);

	const patternsInsertionIndex = useSelect(
		( select ) => {
			const { getBlockIndex, getBlockCount } = select( blockEditorStore );
			return clientId
				? getBlockIndex( clientId )
				: getBlockCount( rootClientId ?? '' );
		},
		[ clientId, rootClientId ]
	);

	const { setInserterIsOpened, insertionIndex } = useSelect(
		( select ) => {
			const { getSettings, getBlockIndex, getBlockCount } =
				select( blockEditorStore );
			const settings = getSettings();
			// A missing client ID has no index.
			const index = getBlockIndex( clientId as string );
			const blockCount = getBlockCount();

			return {
				setInserterIsOpened: settings.__experimentalSetIsInserterOpened,
				insertionIndex: index === -1 ? blockCount : index,
			};
		},
		[ clientId ]
	);

	const showSearch =
		hasSearch && ( onlyPatterns || blockTypes.length > SEARCH_THRESHOLD );
	const showExpand = onlyPatterns || !! setInserterIsOpened;

	useEffect( () => {
		if ( setInserterIsOpened ) {
			setInserterIsOpened( false );
		}
	}, [ setInserterIsOpened ] );

	// When clicking Browse All select the appropriate block so as
	// the insertion point can work as expected.
	const onBrowseAll = () => {
		// The button renders only with the setting.
		setInserterIsOpened!( {
			filterValue,
			onSelect,
			rootClientId,
			insertionIndex,
		} );
	};

	return (
		<div
			className={ clsx( 'block-editor-inserter__quick-inserter', {
				'has-search': showSearch,
				'has-expand': showExpand,
				'has-patterns-only': onlyPatterns,
			} ) }
		>
			{ showSearch && (
				<SearchControl
					className="block-editor-inserter__search"
					value={ filterValue }
					onChange={ ( value ) => {
						setFilterValue( value );
					} }
					label={ __( 'Search' ) }
					placeholder={ __( 'Search' ) }
				/>
			) }

			<div className="block-editor-inserter__quick-inserter-results">
				<InserterSearchResults
					filterValue={ filterValue }
					onSelect={ onSelect }
					rootClientId={ rootClientId }
					clientId={ clientId }
					isAppender={ isAppender }
					maxBlockPatterns={
						// eslint-disable-next-line no-nested-ternary
						onlyPatterns
							? SHOWN_PATTERNS_ONLY
							: filterValue
								? SHOWN_BLOCK_PATTERNS
								: 0
					}
					maxBlockTypes={ onlyPatterns ? 0 : SHOWN_BLOCK_TYPES }
					isDraggable={ false }
					selectBlockOnInsert={ selectBlockOnInsert }
					isQuick
				/>
				{ showExpand && (
					<div className="block-editor-inserter__quick-inserter-expand">
						<WCButton
							className="block-editor-inserter__quick-inserter-expand-toggle"
							__next40pxDefaultSize
							variant="secondary"
							onClick={
								onlyPatterns
									? () => setIsPatternsModalOpen( true )
									: onBrowseAll
							}
							aria-label={
								onlyPatterns
									? undefined
									: __(
											'Browse all. This will open the main inserter panel in the editor toolbar.'
										)
							}
						>
							{ onlyPatterns
								? __( 'Browse all patterns' )
								: __( 'Browse all' ) }
						</WCButton>
					</div>
				) }
			</div>
			{ isPatternsModalOpen && (
				<PatternsModal
					rootClientId={ rootClientId ?? '' }
					insertionIndex={ patternsInsertionIndex }
					onClose={ () => {
						setIsPatternsModalOpen( false );
						// Closes the quick inserter along with the modal.
						onSelect?.( [] );
					} }
				/>
			) }
		</div>
	);
}
