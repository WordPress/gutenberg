import { useInnerBlocksProps, useBlockProps } from '@wordpress/block-editor';
import type { QuerySaveProps } from './types';

export default function save( {
	attributes: { tagName: Tag = 'div' },
}: QuerySaveProps ) {
	const blockProps = useBlockProps.save();
	const innerBlocksProps = useInnerBlocksProps.save( blockProps );
	return <Tag { ...innerBlocksProps } />;
}
