import type { BlockEditProps } from '@wordpress/blocks';
import {
	useBlockProps,
	useInnerBlocksProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import type {
	AccordionPanelAttributes,
	AccordionPanelBlockContext,
} from './types';

export default function Edit( {
	attributes,
	context,
	clientId,
	isSelected,
}: BlockEditProps< AccordionPanelAttributes > & {
	context: AccordionPanelBlockContext;
} ) {
	const { allowedBlocks, templateLock } = attributes;
	const openByDefault = context[ 'core/accordion-open-by-default' ];
	const { hasSelection } = useSelect(
		( select ) => {
			if ( isSelected || openByDefault ) {
				return { hasSelection: true };
			}

			const {
				getBlockRootClientId,
				isBlockSelected,
				hasSelectedInnerBlock,
			} = select( blockEditorStore );
			const rootClientId = getBlockRootClientId( clientId );
			return {
				hasSelection:
					isBlockSelected( rootClientId ) ||
					hasSelectedInnerBlock( rootClientId!, true ),
			};
		},
		[ clientId, isSelected, openByDefault ]
	);
	const blockProps = useBlockProps( {
		hidden: ! hasSelection,
		role: 'region',
	} );

	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		allowedBlocks,
		templateLock,
	} );

	return <div { ...innerBlocksProps } />;
}
