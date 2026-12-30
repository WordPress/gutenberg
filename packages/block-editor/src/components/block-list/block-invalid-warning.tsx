import { __, _x } from '@wordpress/i18n';
import { Button as WCButton, Modal } from '@wordpress/components';
import { useState, useCallback, useMemo } from '@wordpress/element';
import {
	createBlock,
	rawHandler,
	privateApis as blocksPrivateApis,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import Warning from '../warning';
import BlockCompare from '../block-compare';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import type { InvalidBlock } from '../block-compare/types';
import type { WarningSecondaryAction } from '../warning/types';

const { getInsertableBlocks } = unlock( blocksPrivateApis );

const blockToBlocks = ( block: Block ) =>
	rawHandler( {
		// Invalid blocks keep their original content.
		HTML: block.originalContent as string,
	} );

export default function BlockInvalidWarning( {
	clientId,
}: {
	clientId: string;
} ) {
	const { block, canInsertHTMLBlock } = useSelect(
		( select ) => {
			const { canInsertBlockType, getBlock, getBlockRootClientId } =
				select( blockEditorStore );

			const rootClientId = getBlockRootClientId( clientId );

			return {
				// The warning only renders for an existing invalid block, which
				// keeps its original content.
				block: getBlock( clientId ) as InvalidBlock,
				canInsertHTMLBlock: canInsertBlockType(
					'core/html',
					rootClientId
				),
			};
		},
		[ clientId ]
	);
	const { canInsertBlockType, getBlockName, getBlockRootClientId } =
		useSelect( blockEditorStore );
	const { replaceBlock, updateBlock } = useDispatch( blockEditorStore );

	const [ compare, setCompare ] = useState( false );
	const onCompareClose = useCallback( () => setCompare( false ), [] );

	const convert = useMemo(
		() => ( {
			toHTML() {
				const htmlBlock = createBlock(
					'core/html',
					{},
					[],
					[ block.originalContent ]
				);
				return replaceBlock( block.clientId, htmlBlock );
			},
			toBlocks() {
				const rootClientId = getBlockRootClientId( block.clientId );
				const newBlocks = getInsertableBlocks(
					blockToBlocks( block ),
					getBlockName( rootClientId ),
					( { name }: Block ) =>
						canInsertBlockType( name, rootClientId )
				);

				if ( newBlocks ) {
					replaceBlock( block.clientId, newBlocks );
				}
			},
			toRecoveredBlock() {
				// Unlike replacing the block, this works when a template
				// lock prevents insertion. Without its invalid source, the
				// block keeps later edits if it becomes invalid again.
				return updateBlock( block.clientId, {
					isValid: true,
					__unstableBlockSource: undefined,
				} );
			},
		} ),
		[
			block,
			replaceBlock,
			canInsertBlockType,
			getBlockName,
			getBlockRootClientId,
			updateBlock,
		]
	);

	const secondaryActions = useMemo(
		() =>
			// `filter` drops the `false` entries.
			[
				{
					// translators: Button to fix block content
					title: _x( 'Resolve', 'imperative verb' ),
					onClick: () => setCompare( true ),
				},
				canInsertHTMLBlock && {
					title: __( 'Convert to HTML' ),
					onClick: convert.toHTML,
				},
			].filter( Boolean ) as WarningSecondaryAction[],
		[ canInsertHTMLBlock, convert ]
	);

	return (
		<>
			<Warning
				actions={ [
					<WCButton
						__next40pxDefaultSize
						key="recover"
						onClick={ convert.toRecoveredBlock }
						variant="primary"
					>
						{ __( 'Attempt recovery' ) }
					</WCButton>,
				] }
				secondaryActions={ secondaryActions }
			>
				{ __( 'Block contains unexpected or invalid content.' ) }
			</Warning>
			{ compare && (
				<Modal
					title={
						// translators: Dialog title to fix block content
						__( 'Resolve Block' )
					}
					onRequestClose={ onCompareClose }
					className="block-editor-block-compare"
				>
					<BlockCompare
						block={ block }
						onKeep={ convert.toHTML }
						onConvert={ convert.toBlocks }
						convertor={ blockToBlocks }
						convertButtonText={ __( 'Convert to Blocks' ) }
					/>
				</Modal>
			) }
		</>
	);
}
