import { useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import getPlacementProps from './get-placement-props';
import type { TabsAttributes } from './types';

export default function save( {
	attributes,
}: BlockSaveProps< TabsAttributes > ) {
	const blockProps = useBlockProps.save( getPlacementProps( attributes ) );
	const innerBlocksProps = useInnerBlocksProps.save( blockProps );

	return <div { ...innerBlocksProps } />;
}
