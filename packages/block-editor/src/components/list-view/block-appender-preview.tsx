import type { AnimationEvent, CSSProperties } from 'react';
import clsx from 'clsx';
import { store as blocksStore } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import { useReducedMotion } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { plus } from '@wordpress/icons';
import { useBlockAppenderPreview } from './context';
import BlockIcon from '../block-icon';
import useBlockDisplayTitle from '../block-title/use-block-display-title';
import { store as blockEditorStore } from '../../store';
import type { BlockListSettings } from '../../store/types';

/**
 * The space that opens after a block's last inner block while the + in its
 * row is hovered or focused, outlining where the new block will go. It is
 * not a row of the tree grid, so the arrow keys and screen readers pass over
 * it.
 *
 * @param props               Component props.
 * @param props.clientId      The block the + adds to.
 * @param props.level         The nesting level of the block's inner blocks.
 * @param props.innerRowCount The rows between the block's row and the space.
 */
export default function ListViewBlockAppenderPreview( {
	clientId,
	level,
	innerRowCount,
}: {
	clientId: string;
	level: number;
	innerRowCount: number;
} ) {
	const { clientId: previewClientId, isInstant } = useBlockAppenderPreview();
	const isOpen = previewClientId === clientId;
	const reducedMotion = useReducedMotion();
	// Stays rendered after closing until the space has slid shut.
	const [ isRendered, setIsRendered ] = useState( isOpen );
	const blockTitle = useBlockDisplayTitle( {
		clientId,
		context: 'list-view',
	} );
	// The icon of the block the + adds without asking which, the way the
	// inserter works it out, or a + when it asks.
	const icon = useSelect(
		( select ) => {
			const {
				getAllowedBlocks,
				getBlockListSettings,
				getDirectInsertBlock,
			} = select( blockEditorStore );
			const {
				getActiveBlockVariation,
				getBlockType,
				getBlockVariations,
			} = select( blocksStore );
			let block: BlockListSettings[ 'defaultBlock' ] | null =
				getDirectInsertBlock( clientId ) || null;
			if ( ! block ) {
				const allowedBlocks = getAllowedBlocks( clientId );
				// `core/block` is listed by name, so it has no variations.
				const onlyBlockType =
					allowedBlocks?.length === 1
						? ( allowedBlocks[ 0 ] as BlockType )
						: null;
				if (
					onlyBlockType &&
					! getBlockVariations( onlyBlockType.name, 'inserter' )
						?.length
				) {
					const { defaultBlock } =
						getBlockListSettings( clientId ) ?? {};
					block =
						defaultBlock?.name === onlyBlockType.name
							? defaultBlock
							: { name: onlyBlockType.name };
				}
			}
			if ( ! block ) {
				return plus;
			}
			return (
				getActiveBlockVariation( block.name, block.attributes ?? {} )
					?.icon ?? getBlockType( block.name )?.icon
			);
		},
		[ clientId ]
	);

	if ( isOpen && ! isRendered ) {
		setIsRendered( true );
	} else if ( ! isOpen && isRendered && ( isInstant || reducedMotion ) ) {
		setIsRendered( false );
	}

	if ( ! isRendered ) {
		return null;
	}

	return (
		<tr
			className={ clsx( 'block-editor-list-view-block-appender-preview', {
				'is-closing': ! isOpen,
			} ) }
			role="presentation"
			aria-hidden="true"
		>
			{ /* Spans the row's contents, + and Options columns. */ }
			<td
				colSpan={ 3 }
				style={
					{
						'--wp-block-editor--list-view-preview-level': level,
						'--wp-block-editor--list-view-preview-rows':
							innerRowCount,
					} as CSSProperties
				}
			>
				{ /* Runs from the block's icon, down and across to the outline. */ }
				<div className="block-editor-list-view-block-appender-preview__line" />
				<div
					className="block-editor-list-view-block-appender-preview__space"
					onAnimationEnd={ ( event: AnimationEvent ) => {
						if (
							! isOpen &&
							event.target === event.currentTarget
						) {
							setIsRendered( false );
						}
					} }
				>
					<div className="block-editor-list-view-block-appender-preview__outline">
						<BlockIcon icon={ icon } />
						<span className="block-editor-list-view-block-appender-preview__label">
							{ sprintf(
								/* translators: %s: The name of the block that the new block is added to. */
								__( 'Child of %s' ),
								// `sprintf` formats any value for `%s`.
								blockTitle as string
							) }
						</span>
					</div>
				</div>
			</td>
		</tr>
	);
}
