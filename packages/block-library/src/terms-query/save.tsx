import type { ElementType } from 'react';
import { useInnerBlocksProps, useBlockProps } from '@wordpress/block-editor';
import type { TermsQuerySaveProps } from './types';

export default function save( {
	attributes: { tagName: Tag = 'div' },
}: TermsQuerySaveProps ) {
	const TagName = Tag as ElementType;
	const blockProps = useBlockProps.save();
	const innerBlocksProps = useInnerBlocksProps.save( blockProps );
	return <TagName { ...innerBlocksProps } />;
}
