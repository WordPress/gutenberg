import { useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import type { TabsAttributes } from './types';

export default function save( {
	attributes: { tabPlacement },
}: BlockSaveProps< TabsAttributes > ) {
	const blockProps = useBlockProps.save( {
		className:
			tabPlacement === 'beside' ? 'is-tab-placement-beside' : undefined,
	} );
	const innerBlocksProps = useInnerBlocksProps.save( blockProps );

	return <div { ...innerBlocksProps } />;
}
