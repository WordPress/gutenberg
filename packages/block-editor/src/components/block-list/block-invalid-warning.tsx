import { __, _x } from '@wordpress/i18n';
import { Modal } from '@wordpress/components';
import { useState, useCallback, useMemo } from '@wordpress/element';
import {
	createBlock,
	getBlockType,
	rawHandler,
	privateApis as blocksPrivateApis,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import { Notice } from '@wordpress/ui';
import BlockCompare from '../block-compare';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import type { InvalidBlock } from '../block-compare/types';
import { getBlockIconElement } from '../../utils/get-block-icon-element';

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
	const { replaceBlock } = useDispatch( blockEditorStore );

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
				const recoveredBlock = createBlock(
					block.name,
					block.attributes,
					block.innerBlocks
				);
				return replaceBlock( block.clientId, recoveredBlock );
			},
		} ),
		[
			block,
			replaceBlock,
			canInsertBlockType,
			getBlockName,
			getBlockRootClientId,
		]
	);

	const blockType = getBlockType( block.name );

	return (
		<>
			<Notice.Root
				intent="warning"
				icon={ getBlockIconElement( blockType?.icon ) }
				className="block-editor-block-invalid-warning"
			>
				{ blockType?.title && (
					<Notice.Title>{ blockType.title }</Notice.Title>
				) }
				<Notice.Description>
					{ __( 'Block contains unexpected or invalid content.' ) }
				</Notice.Description>
				<Notice.Actions>
					<Notice.ActionButton onClick={ convert.toRecoveredBlock }>
						{ __( 'Attempt recovery' ) }
					</Notice.ActionButton>
					<Notice.ActionButton
						variant="outline"
						onClick={ () => setCompare( true ) }
					>
						{
							// translators: Button to fix block content
							_x( 'Resolve', 'imperative verb' )
						}
					</Notice.ActionButton>
					{ canInsertHTMLBlock && (
						<Notice.ActionButton
							variant="outline"
							onClick={ convert.toHTML }
						>
							{ __( 'Convert to HTML' ) }
						</Notice.ActionButton>
					) }
				</Notice.Actions>
			</Notice.Root>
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
