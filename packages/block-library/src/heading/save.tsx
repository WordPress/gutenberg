import { RichText, useBlockProps } from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import type { HeadingAttributes, HeadingTagName } from './types';

export default function save( {
	attributes,
}: BlockSaveProps< HeadingAttributes > ) {
	const { content, level } = attributes;
	const TagName = ( 'h' + level ) as HeadingTagName;

	return (
		<TagName { ...useBlockProps.save() }>
			<RichText.Content value={ content } />
		</TagName>
	);
}
