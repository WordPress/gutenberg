import type { BlockSaveProps } from '@wordpress/blocks';
import { InnerBlocks, RichText, useBlockProps } from '@wordpress/block-editor';
import type { ListItemAttributes } from './types';

export default function save( {
	attributes,
}: BlockSaveProps< ListItemAttributes > ) {
	return (
		<li { ...useBlockProps.save() }>
			<RichText.Content value={ attributes.content } />
			<InnerBlocks.Content />
		</li>
	);
}
