import {
	createBlock,
	getDefaultBlockName,
	cloneBlock,
} from '@wordpress/blocks';
import { useRefEffect } from '@wordpress/compose';
import { privateApis as richTextPrivateApis } from '@wordpress/rich-text';
import { useRegistry } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { outdentListItems, getOutdentTarget } from '../utils';
import { unlock } from '../../lock-unlock';

const { subscribeOwnedListener } = unlock( richTextPrivateApis );

export default function useEnter( clientId: string ) {
	const registry = useRegistry();
	return useRefEffect(
		( element: HTMLElement ) => {
			function onBeforeInput( event: InputEvent ) {
				if (
					event.defaultPrevented ||
					event.inputType !== 'insertParagraph'
				) {
					return;
				}
				const select = registry.select( blockEditorStore );
				const {
					getBlock,
					getBlockAttributes,
					getBlockRootClientId,
					getBlockIndex,
				} = select;
				const { replaceBlocks, selectStartOfBlock } = unlock(
					registry.dispatch( blockEditorStore )
				);

				const { content } = getBlockAttributes( clientId ) ?? {};
				if ( ( content as string | undefined )?.length ) {
					return;
				}
				event.preventDefault();
				const canOutdent = !! getOutdentTarget( select, clientId );
				if ( canOutdent ) {
					outdentListItems( registry );
					return;
				}
				// Here we are in top level list so we need to split.
				const topParentListBlock = getBlock(
					getBlockRootClientId( clientId )!
				)!;
				const blockIndex = getBlockIndex( clientId );
				const head = cloneBlock( {
					...topParentListBlock,
					innerBlocks: topParentListBlock.innerBlocks.slice(
						0,
						blockIndex
					),
				} );
				const middle = createBlock( getDefaultBlockName()! );
				// Last list item might contain a `list` block innerBlock
				// In that case append remaining innerBlocks blocks.
				const after = [
					...( topParentListBlock.innerBlocks[ blockIndex ]
						.innerBlocks[ 0 ]?.innerBlocks || [] ),
					...topParentListBlock.innerBlocks.slice( blockIndex + 1 ),
				];
				const tail = after.length
					? [
							cloneBlock( {
								...topParentListBlock,
								innerBlocks: after,
							} ),
						]
					: [];
				registry.batch( () => {
					replaceBlocks(
						topParentListBlock.clientId,
						[ head, middle, ...tail ],
						1
					);
					// We manually change the selection here because we are
					// replacing a different block than the selected one.
					selectStartOfBlock( middle.clientId );
				} );
			}

			// Enter is handled on beforeinput: moving focus while the
			// keydown is still being handled leaves the iOS keyboard's
			// auto-capitalization stale. Capture phase so we run before
			// writing-flow's ancestor-bubble handler that gates on
			// `event.defaultPrevented`.
			return subscribeOwnedListener(
				element,
				'beforeinput',
				onBeforeInput,
				true
			);
		},
		[ clientId, registry ]
	);
}
