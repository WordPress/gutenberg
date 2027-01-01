import { useCallback } from '@wordpress/element';
import { useInstanceId } from '@wordpress/compose';
import { CheckboxControl as WCCheckboxControl } from '@wordpress/components';
import type { BlockType, BlockVariation } from '@wordpress/blocks';
import BlockTypesChecklist from './checklist';
import { getVariationId, isMatchingVariation } from './utils';
import type { BlockManagerCategoryProps } from './types';

function BlockManagerCategory( {
	title,
	blockTypes,
	selectedBlockTypes,
	onChange,
	getVariations,
	isMatchingBlock,
	hiddenVariations,
	onChangeHiddenVariations,
	search,
}: BlockManagerCategoryProps ) {
	const instanceId = useInstanceId( BlockManagerCategory );

	const getHiddenVariations = useCallback(
		( types: BlockType[] ) =>
			types
				.flatMap( ( blockType ) =>
					getVariations( blockType ).map( ( variation ) =>
						getVariationId( blockType, variation )
					)
				)
				.filter( ( id ) => hiddenVariations.includes( id ) ),
		[ getVariations, hiddenVariations ]
	);

	const showAllVariations = useCallback(
		( types: BlockType[] ) => {
			const idsToShow = getHiddenVariations( types );
			if ( idsToShow.length ) {
				onChangeHiddenVariations?.(
					hiddenVariations.filter(
						( id ) => ! idsToShow.includes( id )
					)
				);
			}
		},
		[ getHiddenVariations, hiddenVariations, onChangeHiddenVariations ]
	);

	const toggleVisible = useCallback(
		( blockType: BlockType, nextIsChecked: boolean ) => {
			if ( nextIsChecked ) {
				// The block is already selected if only variations are hidden.
				if (
					! selectedBlockTypes.some(
						( { name } ) => name === blockType.name
					)
				) {
					onChange( [ ...selectedBlockTypes, blockType ] );
				}
				showAllVariations( [ blockType ] );
			} else {
				onChange(
					selectedBlockTypes.filter(
						( { name } ) => name !== blockType.name
					)
				);
			}
		},
		[ selectedBlockTypes, onChange, showAllVariations ]
	);

	const toggleVariationVisible = useCallback(
		(
			blockType: BlockType,
			variation: BlockVariation,
			nextIsChecked: boolean
		) => {
			const id = getVariationId( blockType, variation );
			if ( ! nextIsChecked ) {
				onChangeHiddenVariations?.( [ ...hiddenVariations, id ] );
				return;
			}
			if (
				selectedBlockTypes.some(
					( { name } ) => name === blockType.name
				)
			) {
				onChangeHiddenVariations?.(
					hiddenVariations.filter( ( hiddenId ) => hiddenId !== id )
				);
				return;
			}
			// Showing a variation of a hidden block also shows the block, but
			// not its other variations.
			onChange( [ ...selectedBlockTypes, blockType ] );
			onChangeHiddenVariations?.(
				[
					...new Set( [
						...hiddenVariations,
						...getVariations( blockType ).map( ( otherVariation ) =>
							getVariationId( blockType, otherVariation )
						),
					] ),
				].filter( ( hiddenId ) => hiddenId !== id )
			);
		},
		[
			selectedBlockTypes,
			onChange,
			getVariations,
			hiddenVariations,
			onChangeHiddenVariations,
		]
	);

	if ( ! blockTypes.length ) {
		return null;
	}

	const isSelected = ( { name }: BlockType ) =>
		( selectedBlockTypes ?? [] ).some(
			( selectedBlockType ) => selectedBlockType.name === name
		);
	const isVariationVisible = (
		blockType: BlockType,
		variation: BlockVariation
	) =>
		isSelected( blockType ) &&
		! hiddenVariations.includes( getVariationId( blockType, variation ) );

	const checkedBlockNames = blockTypes
		.filter( ( blockType ) => {
			const variations = getVariations( blockType );
			return (
				isSelected( blockType ) &&
				// With a default variation, the inserter doesn't list the block
				// itself, so nothing is left once all variations are hidden.
				( ! variations.some( ( { isDefault } ) => isDefault ) ||
					variations.some( ( variation ) =>
						isVariationVisible( blockType, variation )
					) )
			);
		} )
		.map( ( { name } ) => name );

	// Some blocks are only listed because their variations match the search. The
	// category then stands for those variations, not for the whole block.
	const matchingBlockTypes = blockTypes.filter( isMatchingBlock );
	const matchingVariations = blockTypes
		.filter( ( blockType ) => ! isMatchingBlock( blockType ) )
		.flatMap( ( blockType ) =>
			getVariations( blockType )
				.filter( ( variation ) =>
					isMatchingVariation( variation, search )
				)
				.map( ( variation ) => ( {
					id: getVariationId( blockType, variation ),
					isVisible: isVariationVisible( blockType, variation ),
				} ) )
		);

	const toggleAllVisible = ( nextIsChecked: boolean ) => {
		const matchingIds = matchingVariations.map( ( { id } ) => id );
		if ( ! nextIsChecked ) {
			onChange(
				selectedBlockTypes.filter(
					( { name } ) =>
						! matchingBlockTypes.some(
							( blockType ) => blockType.name === name
						)
				)
			);
			if ( matchingIds.length ) {
				onChangeHiddenVariations?.( [
					...new Set( [ ...hiddenVariations, ...matchingIds ] ),
				] );
			}
			return;
		}

		const blockTypesToShow = blockTypes.filter(
			( blockType ) => ! isSelected( blockType )
		);
		onChange( [ ...selectedBlockTypes, ...blockTypesToShow ] );

		const idsToShow = [
			...getHiddenVariations( matchingBlockTypes ),
			...matchingIds,
		];
		// Don't show the other variations of blocks that were hidden.
		const idsToHide = blockTypesToShow
			.filter( ( blockType ) => ! isMatchingBlock( blockType ) )
			.flatMap( ( blockType ) =>
				getVariations( blockType ).map( ( variation ) =>
					getVariationId( blockType, variation )
				)
			);
		if ( idsToShow.length ) {
			onChangeHiddenVariations?.(
				[ ...new Set( [ ...hiddenVariations, ...idsToHide ] ) ].filter(
					( id ) => ! idsToShow.includes( id )
				)
			);
		}
	};

	const titleId = 'block-editor-block-manager__category-title-' + instanceId;

	const isAllChecked =
		matchingBlockTypes.every( ( { name } ) =>
			checkedBlockNames.includes( name )
		) &&
		getHiddenVariations( matchingBlockTypes ).length === 0 &&
		matchingVariations.every( ( { isVisible } ) => isVisible );
	const isIndeterminate =
		! isAllChecked &&
		( matchingBlockTypes.some( ( { name } ) =>
			checkedBlockNames.includes( name )
		) ||
			matchingVariations.some( ( { isVisible } ) => isVisible ) );

	return (
		<div
			role="group"
			aria-labelledby={ titleId }
			className="block-editor-block-manager__category"
		>
			<WCCheckboxControl
				checked={ isAllChecked }
				onChange={ toggleAllVisible }
				className="block-editor-block-manager__category-title"
				indeterminate={ isIndeterminate }
				// The label renders as a node, so the title can carry its ID.
				label={
					(
						<span
							id={ titleId }
							className="block-editor-block-manager__category-title-label"
						>
							{ title }
						</span>
					 ) as unknown as string
				}
			/>
			<BlockTypesChecklist
				blockTypes={ blockTypes }
				value={ checkedBlockNames }
				onItemChange={ toggleVisible }
				getVariations={ getVariations }
				hiddenVariations={ hiddenVariations }
				onVariationChange={ toggleVariationVisible }
				search={ search }
			/>
		</div>
	);
}

export default BlockManagerCategory;
