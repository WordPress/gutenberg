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
import { DEFAULT_BLOCK, PRIORITIZED_INSERTER_BLOCKS } from '../constants';
import type { NavigationInnerBlocksProps } from '../types';

type EntityBlockEditorResult = ReturnType< typeof useEntityBlockEditor >;

// Passed only when the inner blocks are controlled by a `wp_navigation` post.
interface InnerBlocksValueProps {
	blocks?: EntityBlockEditorResult[ 0 ];
	onInput?: EntityBlockEditorResult[ 1 ];
	onChange?: EntityBlockEditorResult[ 2 ];
}

function NavigationInnerBlocksBase( {
	clientId,
	hasCustomPlaceholder,
	orientation,
	templateLock,
	blocks,
	onInput,
	onChange,
}: NavigationInnerBlocksProps & InnerBlocksValueProps ) {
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

	// When the block is selected itself or has a top level item selected that
	// doesn't itself have children, show the standard appender. Else show no
	// appender.
	const parentOrChildHasSelection =
		isSelected ||
		( isImmediateParentOfSelectedBlock && ! selectedBlockHasChildren );

	const placeholder = useMemo( () => <PlaceholderPreview />, [] );

	// Controlled inner blocks are passed in as `blocks`. Uncontrolled inner
	// blocks live in the block editor store like any other block's.
	const uncontrolledBlockCount = useSelect(
		( select ) =>
			blocks ? 0 : select( blockEditorStore ).getBlockCount( clientId ),
		[ blocks, clientId ]
	);
	const hasMenuItems = blocks ? !! blocks.length : !! uncontrolledBlockCount;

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
			value: blocks,
			onInput,
			onChange,
			prioritizedInserterBlocks: PRIORITIZED_INSERTER_BLOCKS,
			defaultBlock: DEFAULT_BLOCK,
			directInsert: true,
			orientation,
			templateLock,
			renderAppender,
			placeholder: showPlaceholder ? placeholder : undefined,
			__experimentalCaptureToolbars: true,
			__unstableDisableLayoutClassNames: true,
		}
	);

	return <div { ...innerBlocksProps } />;
}

/**
 * Inner blocks synced with the `wp_navigation` entity in the current
 * `EntityProvider`.
 *
 * @param props Component props.
 */
export default function NavigationInnerBlocks(
	props: NavigationInnerBlocksProps
) {
	const [ blocks, onInput, onChange ] = useEntityBlockEditor(
		'postType',
		'wp_navigation'
	);

	return (
		<NavigationInnerBlocksBase
			{ ...props }
			blocks={ blocks }
			onInput={ onInput }
			onChange={ onChange }
		/>
	);
}

/**
 * Inner blocks that belong to the Navigation block itself and are saved in the
 * post content, like any other block's inner blocks.
 *
 * @param props Component props.
 */
export function UncontrolledNavigationInnerBlocks(
	props: NavigationInnerBlocksProps
) {
	return <NavigationInnerBlocksBase { ...props } />;
}
