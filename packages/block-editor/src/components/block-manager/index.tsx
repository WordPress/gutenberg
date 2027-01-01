import { store as blocksStore } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import { useSelect } from '@wordpress/data';
import {
	SearchControl,
	CheckboxControl as WCCheckboxControl,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useCallback, useEffect, useState } from '@wordpress/element';
import { useDebounce } from '@wordpress/compose';
import { speak } from '@wordpress/a11y';
import BlockManagerCategory from './category';
import { isMatchingVariation } from './utils';
import type { BlockManagerProps } from './types';

const EMPTY_ARRAY: never[] = [];

/**
 * Provides a list of blocks with checkboxes.
 *
 * @param props                          Props.
 * @param props.blockTypes               An array of blocks.
 * @param props.selectedBlockTypes       An array of selected blocks.
 * @param props.onChange                 Function to be called when the selected blocks change.
 * @param props.showSelectAll            Whether to show the select all checkbox.
 * @param props.hiddenVariations         IDs of the block variations that are not selected.
 * @param props.onChangeHiddenVariations Function to be called when the hidden variations change.
 */
export default function BlockManager( {
	blockTypes,
	selectedBlockTypes,
	onChange,
	showSelectAll = true,
	hiddenVariations = EMPTY_ARRAY,
	onChangeHiddenVariations,
}: BlockManagerProps ) {
	const debouncedSpeak = useDebounce( speak, 500 );
	const [ search, setSearch ] = useState( '' );
	const { categories, isMatchingSearchTerm, getBlockVariations } = useSelect(
		( select ) => {
			return {
				categories: select( blocksStore ).getCategories(),
				isMatchingSearchTerm:
					select( blocksStore ).isMatchingSearchTerm,
				getBlockVariations: select( blocksStore ).getBlockVariations,
			};
		},
		[]
	);

	const hasVariations = !! onChangeHiddenVariations;
	const getVariations = useCallback(
		( blockType: BlockType ) =>
			( hasVariations &&
				getBlockVariations( blockType.name, 'inserter' )
					// The inserter falls back to the title of the block too.
					?.map( ( variation ) => ( {
						...variation,
						title: variation.title || blockType.title,
					} ) )
					// A default variation replaces the block in the inserter.
					// Skip it if it's the same to users, such as "Group".
					.filter(
						( variation ) =>
							! variation.isDefault ||
							variation.title !== blockType.title
					) ) ||
			EMPTY_ARRAY,
		[ hasVariations, getBlockVariations ]
	);

	const isMatchingBlock = useCallback(
		( blockType: BlockType ) =>
			! search || isMatchingSearchTerm( blockType, search ),
		[ search, isMatchingSearchTerm ]
	);

	const filteredBlockTypes = blockTypes.filter(
		( blockType ) =>
			isMatchingBlock( blockType ) ||
			getVariations( blockType ).some( ( variation ) =>
				isMatchingVariation( variation, search )
			)
	);

	const isIndeterminate =
		selectedBlockTypes.length > 0 &&
		selectedBlockTypes.length !== blockTypes.length;

	const isAllChecked =
		blockTypes.length > 0 &&
		selectedBlockTypes.length === blockTypes.length;

	// Announce search results on change
	useEffect( () => {
		if ( ! search ) {
			return;
		}
		const count = filteredBlockTypes.length;
		const resultsFoundMessage = sprintf(
			/* translators: %d: number of results. */
			_n( '%d result found.', '%d results found.', count ),
			count
		);
		debouncedSpeak( resultsFoundMessage );
	}, [ filteredBlockTypes?.length, search, debouncedSpeak ] );

	return (
		<VStack className="block-editor-block-manager__content" spacing={ 4 }>
			<SearchControl
				label={ __( 'Search for a block' ) }
				placeholder={ __( 'Search for a block' ) }
				value={ search }
				onChange={ ( nextSearch ) => setSearch( nextSearch ) }
				className="block-editor-block-manager__search"
			/>
			{ showSelectAll && (
				<WCCheckboxControl
					className="block-editor-block-manager__select-all"
					label={ __( 'Select all' ) }
					checked={ isAllChecked }
					onChange={ () => {
						if ( isAllChecked ) {
							onChange( [] );
						} else {
							onChange( blockTypes );
						}
					} }
					indeterminate={ isIndeterminate }
				/>
			) }
			<div
				// The attribute takes the string as given.
				tabIndex={ '0' as unknown as number }
				role="region"
				aria-label={ __( 'Available block types' ) }
				className="block-editor-block-manager__results"
			>
				{ filteredBlockTypes.length === 0 && (
					<p className="block-editor-block-manager__no-results">
						{ __( 'No blocks found.' ) }
					</p>
				) }
				{ categories.map( ( category ) => (
					<BlockManagerCategory
						key={ category.slug }
						title={ category.title }
						blockTypes={ filteredBlockTypes.filter(
							( blockType ) =>
								blockType.category === category.slug
						) }
						selectedBlockTypes={ selectedBlockTypes }
						onChange={ onChange }
						getVariations={ getVariations }
						isMatchingBlock={ isMatchingBlock }
						hiddenVariations={ hiddenVariations }
						onChangeHiddenVariations={ onChangeHiddenVariations }
						search={ search }
					/>
				) ) }
				<BlockManagerCategory
					title={ __( 'Uncategorized' ) }
					blockTypes={ filteredBlockTypes.filter(
						( { category } ) => ! category
					) }
					selectedBlockTypes={ selectedBlockTypes }
					onChange={ onChange }
					getVariations={ getVariations }
					isMatchingBlock={ isMatchingBlock }
					hiddenVariations={ hiddenVariations }
					onChangeHiddenVariations={ onChangeHiddenVariations }
					search={ search }
				/>
			</div>
		</VStack>
	);
}
