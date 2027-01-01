import { useCallback } from '@wordpress/element';
import { useInstanceId } from '@wordpress/compose';
import { CheckboxControl as WCCheckboxControl } from '@wordpress/components';
import type { BlockType, BlockVariation } from '@wordpress/blocks';
import BlockTypesChecklist from './checklist';
import { getVariationId } from './utils';
import type { BlockManagerCategoryProps } from './types';

function BlockManagerCategory( {
	title,
	blockTypes,
	selectedBlockTypes,
	onChange,
	getVariations,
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

	const toggleAllVisible = useCallback(
		( nextIsChecked: boolean ) => {
			if ( nextIsChecked ) {
				onChange( [
					...selectedBlockTypes,
					...blockTypes.filter(
						( blockType ) =>
							! selectedBlockTypes.find(
								( { name } ) => name === blockType.name
							)
					),
				] );
				showAllVariations( blockTypes );
			} else {
				onChange(
					selectedBlockTypes.filter(
						( selectedBlockType ) =>
							! blockTypes.find(
								( { name } ) => name === selectedBlockType.name
							)
					)
				);
			}
		},
		[ blockTypes, selectedBlockTypes, onChange, showAllVariations ]
	);

	if ( ! blockTypes.length ) {
		return null;
	}

	const checkedBlockNames = blockTypes
		.map( ( { name } ) => name )
		.filter( ( type ) =>
			( selectedBlockTypes ?? [] ).some(
				( selectedBlockType ) => selectedBlockType.name === type
			)
		);

	const titleId = 'block-editor-block-manager__category-title-' + instanceId;

	const isAllChecked =
		checkedBlockNames.length === blockTypes.length &&
		getHiddenVariations( blockTypes ).length === 0;
	const isIndeterminate = ! isAllChecked && checkedBlockNames.length > 0;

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
