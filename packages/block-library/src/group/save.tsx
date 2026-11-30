import { useInnerBlocksProps, useBlockProps } from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import type { GroupAttributes } from './types';

export default function save( {
	attributes: { tagName: Tag },
}: BlockSaveProps< GroupAttributes > ) {
	const TagComponent = Tag as 'div';
	return (
		<TagComponent { ...useInnerBlocksProps.save( useBlockProps.save() ) } />
	);
}
