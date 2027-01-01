import type { BlockType, BlockVariation } from '@wordpress/blocks';

/**
 * Props of `BlockManager`.
 */
export interface BlockManagerProps {
	/**
	 * An array of blocks.
	 */
	blockTypes: BlockType[];
	/**
	 * An array of selected blocks.
	 */
	selectedBlockTypes: BlockType[];
	/**
	 * Function to be called when the selected blocks change.
	 */
	onChange: ( selectedBlockTypes: BlockType[] ) => void;
	/**
	 * Whether to show the select all checkbox.
	 */
	showSelectAll?: boolean;
	/**
	 * The IDs of the block variations that are not selected, in the
	 * `blockName/variationName` format.
	 */
	hiddenVariations?: string[];
	/**
	 * Function to be called when the hidden variations change. Variations are
	 * only listed when it is set.
	 */
	onChangeHiddenVariations?: ( hiddenVariations: string[] ) => void;
}

/**
 * Props of the block types of one category in `BlockManager`.
 */
export interface BlockManagerCategoryProps {
	title: string;
	blockTypes: BlockType[];
	selectedBlockTypes: BlockType[];
	onChange: ( selectedBlockTypes: BlockType[] ) => void;
	getVariations: ( blockType: BlockType ) => BlockVariation[];
	/**
	 * Whether the block itself matches the search, not only its variations.
	 */
	isMatchingBlock: ( blockType: BlockType ) => boolean;
	hiddenVariations: string[];
	onChangeHiddenVariations?: ( hiddenVariations: string[] ) => void;
	search: string;
}

/**
 * Props of the checklist of block types in `BlockManager`.
 */
export interface BlockTypesChecklistProps {
	blockTypes: BlockType[];
	/**
	 * The names of the checked block types.
	 */
	value: string[];
	onItemChange: ( blockType: BlockType, nextIsChecked: boolean ) => void;
	getVariations: ( blockType: BlockType ) => BlockVariation[];
	hiddenVariations: string[];
	onVariationChange: (
		blockType: BlockType,
		variation: BlockVariation,
		nextIsChecked: boolean
	) => void;
	search: string;
}

/**
 * Props of a block type in the checklist of `BlockManager`.
 */
export interface BlockTypesChecklistItemProps extends Pick<
	BlockTypesChecklistProps,
	'hiddenVariations' | 'onItemChange' | 'onVariationChange' | 'search'
> {
	blockType: BlockType;
	isChecked: boolean;
	variations: BlockVariation[];
}
