import { useEntityBlockEditor } from '@wordpress/core-data';
import {
	useInnerBlocksProps,
	InnerBlocks,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { useMemo } from '@wordpress/element';
import type { ComponentType } from 'react';
import PlaceholderPreview from './placeholder/placeholder-preview';
import UnsavedInnerBlocks from './unsaved-inner-blocks';
import { DEFAULT_BLOCK, PRIORITIZED_INSERTER_BLOCKS } from '../constants';
import type { NavigationInnerBlocksProps } from '../types';

export default function NavigationInnerBlocks( {
	clientId,
	hasCustomPlaceholder,
	orientation,
	templateLock,
	uncontrolledBlocks,
	createNavigationMenu,
	isCreating,
}: NavigationInnerBlocksProps ) {
	const {
		isImmediateParentOfSelectedBlock,
		selectedBlockHasChildren,
		isSelected,
		hasSelectedDescendant,
	} = useSelect(
		( select ) => {
			const {
				getBlockCount,
				hasSelectedInnerBlock,
				getSelectedBlockClientId,
			} = select( blockEditorStore );
			const selectedBlockId = getSelectedBlockClientId();

			return {
				isImmediateParentOfSelectedBlock: hasSelectedInnerBlock(
					clientId,
					false
				),
				selectedBlockHasChildren: !! getBlockCount( selectedBlockId ),
				hasSelectedDescendant: hasSelectedInnerBlock( clientId, true ),

				// This prop is already available but computing it here ensures it's
				// fresh compared to isImmediateParentOfSelectedBlock.
				isSelected: selectedBlockId === clientId,
			};
		},
		[ clientId ]
	);

	const [ blocks, onInput, onChange ] = useEntityBlockEditor(
		'postType',
		'wp_navigation'
	);

	// When the block is selected itself or has a top level item selected that
	// doesn't itself have children, show the standard appender. Else show no
	// appender.
	const parentOrChildHasSelection =
		isSelected ||
		( isImmediateParentOfSelectedBlock && ! selectedBlockHasChildren );

	const placeholder = useMemo( () => <PlaceholderPreview />, [] );

	const hasMenuItems = !! ( uncontrolledBlocks || blocks )?.length;

	// If there is a `ref` attribute pointing to a `wp_navigation` but
	// that menu has no **items** (i.e. empty) then show a placeholder.
	// The block must also be selected else the placeholder will display
	// alongside the appender.
	const showPlaceholder =
		! hasCustomPlaceholder && ! hasMenuItems && ! isSelected;

	// When the block is selected but has no items yet, show the button
	// appender. Otherwise, show the dropdown appender.
	// As an exception to other blocks which feature nesting, the appender stays
	// visible even when a child block (or a submenu item) is selected.
	// See https://github.com/WordPress/gutenberg/issues/37572.
	let renderAppender: false | ComponentType = false;
	if ( isSelected && ! hasMenuItems ) {
		renderAppender = InnerBlocks.ButtonBlockAppender;
	} else if ( parentOrChildHasSelection || hasSelectedDescendant ) {
		renderAppender = InnerBlocks.DefaultBlockAppender;
	}

	const innerBlocksProps = useInnerBlocksProps(
		{
			className: 'wp-block-navigation__container',
		},
		{
			value: uncontrolledBlocks ? undefined : blocks,
			onInput,
			onChange,
			prioritizedInserterBlocks: uncontrolledBlocks
				? undefined
				: PRIORITIZED_INSERTER_BLOCKS,
			defaultBlock: DEFAULT_BLOCK,
			directInsert: true,
			orientation: uncontrolledBlocks ? undefined : orientation,
			templateLock: uncontrolledBlocks ? undefined : templateLock,
			// Inline blocks keep their default appender until the menu is saved.
			renderAppender:
				uncontrolledBlocks && renderAppender
					? undefined
					: renderAppender,
			placeholder: showPlaceholder ? placeholder : undefined,
			__experimentalCaptureToolbars: ! uncontrolledBlocks,
			__unstableDisableLayoutClassNames: ! uncontrolledBlocks,
		}
	);

	return (
		<>
			{ uncontrolledBlocks && (
				<UnsavedInnerBlocks
					blocks={ uncontrolledBlocks }
					createNavigationMenu={ createNavigationMenu }
					isCreating={ isCreating }
					hasSelection={ isSelected || hasSelectedDescendant }
				/>
			) }
			<div { ...innerBlocksProps } />
		</>
	);
}
