import { __, _n, sprintf } from '@wordpress/i18n';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of Menu, pending WordPress/gutenberg#76135.
	Menu,
} from '@wordpress/ui';
import {
	ToolbarButton,
	ToolbarGroup,
	ToolbarItem,
} from '@wordpress/components';
import {
	switchToBlockType,
	store as blocksStore,
	isReusableBlock,
	isTemplatePart,
} from '@wordpress/blocks';
import { useSelect, useDispatch } from '@wordpress/data';
import { useState } from '@wordpress/element';
import type { Block } from '@wordpress/blocks';
import { store as blockEditorStore } from '../../store';
import BlockTransformationsMenu from './block-transformations-menu';
import { useBlockVariationTransforms } from './block-variation-transformations';
import BlockStylesSubmenu from './block-styles-submenu';
import PatternTransformationsMenu from './pattern-transformations-menu';
import useTransformedPatterns from './use-transformed-patterns';
import type {
	BlockSwitcherDropdownMenuContentsProps,
	BlockSwitcherProps,
} from './types';

function BlockSwitcherDropdownMenuContents( {
	onClose,
	clientIds,
}: BlockSwitcherDropdownMenuContentsProps ) {
	const { replaceBlocks, multiSelect, updateBlockAttributes } =
		useDispatch( blockEditorStore );
	const {
		possibleBlockTransformations,
		patterns,
		blocks,
		canRemove,
		hasBlockStyles,
	} = useSelect(
		( select ) => {
			const {
				getBlocksByClientId,
				getBlockRootClientId,
				getBlockTransformItems,
				__experimentalGetPatternTransformItems,
				canRemoveBlocks,
				getBlockName,
			} = select( blockEditorStore );
			const { getBlockStyles } = select( blocksStore );
			const rootClientId = getBlockRootClientId( clientIds[ 0 ] );
			// The selected blocks exist.
			const _blocks = getBlocksByClientId( clientIds ) as Block[];
			const _isSingleBlock = clientIds.length === 1;
			const _blockName = _isSingleBlock && getBlockName( clientIds[ 0 ] );
			const _hasBlockStyles =
				_isSingleBlock &&
				// Only read for a single block, which exists.
				!! getBlockStyles( _blockName as string )?.length;
			return {
				blocks: _blocks,
				possibleBlockTransformations: getBlockTransformItems(
					_blocks,
					rootClientId
				),
				patterns: __experimentalGetPatternTransformItems(
					_blocks,
					rootClientId
				),
				canRemove: canRemoveBlocks( clientIds ),
				hasBlockStyles: _hasBlockStyles,
			};
		},
		[ clientIds ]
	);
	const blockVariationTransformations = useBlockVariationTransforms( {
		clientIds,
		blocks,
	} );
	const filteredBlockTransformations = possibleBlockTransformations.filter(
		( { name, variationName } ) =>
			name !== blocks[ 0 ]?.name ||
			! variationName ||
			! blockVariationTransformations?.some(
				( variation ) => variation.name === variationName
			)
	);
	function selectForMultipleBlocks( insertedBlocks: Block[] ) {
		if ( insertedBlocks.length > 1 ) {
			multiSelect(
				insertedBlocks[ 0 ].clientId,
				insertedBlocks[ insertedBlocks.length - 1 ].clientId
			);
		}
	}
	// Simple block transformation based on the `Block Transforms` API.
	function onBlockTransform( name: string, variationName?: string ) {
		// The offered transformations apply to the blocks.
		const newBlocks = switchToBlockType( blocks, name, variationName )!;
		replaceBlocks( clientIds, newBlocks );
		selectForMultipleBlocks( newBlocks );
	}
	function onBlockVariationTransform( name: string ) {
		const newBlocks = switchToBlockType(
			blocks[ 0 ],
			blocks[ 0 ].name,
			name
		);
		if ( newBlocks ) {
			const [ newBlock, ...rest ] = newBlocks;
			// Reusing the client ID updates the block in place instead of remounting it.
			const replacements =
				newBlock.name === blocks[ 0 ].name
					? [
							{ ...newBlock, clientId: blocks[ 0 ].clientId },
							...rest,
						]
					: newBlocks;
			replaceBlocks( clientIds, replacements );
			selectForMultipleBlocks( replacements );
			return;
		}
		updateBlockAttributes( blocks[ 0 ].clientId, {
			// The selected variation is one of the transformations.
			...blockVariationTransformations!.find(
				( { name: variationName } ) => variationName === name
			)!.attributes,
		} );
	}
	// Pattern transformation through the `Patterns` API.
	function onPatternTransform( transformedBlocks: Block[] ) {
		replaceBlocks( clientIds, transformedBlocks );
		selectForMultipleBlocks( transformedBlocks );
	}

	/**
	 * The `isSynced` check is a stopgap solution here.
	 * Ideally, the Transforms API should handle this
	 * by allowing to exclude blocks from wildcard transformations.
	 */
	const isSingleBlock = blocks.length === 1;
	const isSynced =
		isSingleBlock &&
		( isTemplatePart( blocks[ 0 ] ) || isReusableBlock( blocks[ 0 ] ) );
	const hasPossibleBlockTransformations =
		!! filteredBlockTransformations.length && canRemove && ! isSynced;
	const hasPossibleBlockVariationTransformations =
		!! blockVariationTransformations?.length;
	const transformedPatterns = useTransformedPatterns( patterns, blocks );
	const hasPatternTransformation = !! transformedPatterns.length && canRemove;
	const hasBlockOrBlockVariationTransforms =
		hasPossibleBlockTransformations ||
		hasPossibleBlockVariationTransformations;
	const hasContents =
		hasBlockStyles ||
		hasBlockOrBlockVariationTransforms ||
		hasPatternTransformation;
	const [ openSubmenus, setOpenSubmenus ] = useState( {
		more: false,
		styles: false,
		patterns: false,
	} );
	const setSubmenuOpen = (
		submenu: keyof typeof openSubmenus,
		isOpen: boolean
	) => {
		setOpenSubmenus( ( prev ) =>
			prev[ submenu ] === isOpen ? prev : { ...prev, [ submenu ]: isOpen }
		);
	};
	const isAnySubmenuOpen =
		( hasBlockOrBlockVariationTransforms && openSubmenus.more ) ||
		( hasBlockStyles && openSubmenus.styles ) ||
		( hasPatternTransformation && openSubmenus.patterns );

	if ( ! hasContents ) {
		return (
			<Menu.Item disabled>
				<Menu.ItemLabel>{ __( 'No transforms.' ) }</Menu.ItemLabel>
			</Menu.Item>
		);
	}

	const showSeparator =
		hasBlockOrBlockVariationTransforms &&
		( hasBlockStyles || hasPatternTransformation );

	return (
		<>
			{ hasBlockOrBlockVariationTransforms && (
				<BlockTransformationsMenu
					className="block-editor-block-switcher__transforms__menugroup"
					possibleBlockTransformations={
						filteredBlockTransformations
					}
					possibleBlockVariationTransformations={
						blockVariationTransformations
					}
					blocks={ blocks }
					suppressPreview={ isAnySubmenuOpen }
					onSubmenuOpenChange={ ( isOpen ) =>
						setSubmenuOpen( 'more', isOpen )
					}
					onSelect={ ( name, variationName ) => {
						onBlockTransform( name, variationName );
						onClose();
					} }
					onSelectVariation={ ( name ) => {
						onBlockVariationTransform( name );
						onClose();
					} }
				/>
			) }
			{ showSeparator && <Menu.Separator /> }
			{ hasBlockStyles && (
				<BlockStylesSubmenu
					hoveredBlock={ blocks[ 0 ] }
					onSwitch={ onClose }
					onSubmenuOpenChange={ ( isOpen ) =>
						setSubmenuOpen( 'styles', isOpen )
					}
				/>
			) }
			{ hasPatternTransformation && (
				<PatternTransformationsMenu
					patterns={ transformedPatterns }
					onSubmenuOpenChange={ ( isOpen ) =>
						setSubmenuOpen( 'patterns', isOpen )
					}
					onSelect={ ( transformedBlocks ) => {
						onPatternTransform( transformedBlocks );
						onClose();
					} }
				/>
			) }
		</>
	);
}

export const BlockSwitcher = ( {
	children,
	clientIds,
	label,
	text,
}: BlockSwitcherProps ) => {
	const [ open, setOpen ] = useState( false );
	const isSingleBlock = clientIds.length === 1;

	const blockSwitcherDescription = isSingleBlock
		? __( 'Change block type or style' )
		: sprintf(
				/* translators: %d: number of blocks. */
				_n(
					'Change type of %d block',
					'Change type of %d blocks',
					clientIds.length
				),
				clientIds.length
			);
	return (
		<ToolbarGroup className="block-editor-block-switcher">
			<Menu.Root modal={ false } open={ open } onOpenChange={ setOpen }>
				<ToolbarItem>
					{ ( toggleProps ) => (
						<Menu.Trigger
							render={
								<ToolbarButton
									{ ...toggleProps }
									className="block-editor-block-switcher__toggle"
									icon={ children }
									label={ label }
									text={ text }
									description={ blockSwitcherDescription }
								/>
							}
						/>
					) }
				</ToolbarItem>
				<Menu.Popup
					className="block-editor-block-switcher__popup"
					positioner={
						<Menu.Positioner side="bottom" align="start" />
					}
				>
					<BlockSwitcherDropdownMenuContents
						onClose={ () => setOpen( false ) }
						clientIds={ clientIds }
					/>
				</Menu.Popup>
			</Menu.Root>
		</ToolbarGroup>
	);
};

export default BlockSwitcher;
