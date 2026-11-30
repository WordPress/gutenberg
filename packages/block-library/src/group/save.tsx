import { useInnerBlocksProps, useBlockProps } from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import type { GroupAttributes } from './types';

export default function save( {
	attributes: { tagName: Tag = 'div' },
}: BlockSaveProps< GroupAttributes > ) {
	return (
		<Tag
			{ ...useInnerBlocksProps.save(
				useBlockProps.save() as unknown as Record< string, unknown >
			) }
		/>
	);
}
