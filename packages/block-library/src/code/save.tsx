import { RichText, useBlockProps } from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import { escape } from './utils';
import type { CodeAttributes } from './types';

export default function save( {
	attributes,
}: BlockSaveProps< CodeAttributes > ) {
	return (
		<pre { ...useBlockProps.save() }>
			<RichText.Content
				tagName="code"
				// To do: `escape` encodes characters in shortcodes and URLs to
				// prevent embedding in PHP. Ideally checks for the code block,
				// or pre/code tags, should be made on the PHP side?
				value={
					escape(
						typeof attributes.content === 'string'
							? attributes.content
							: (
									attributes.content as unknown as {
										toHTMLString: ( opts: {
											preserveWhiteSpace: boolean;
										} ) => string;
									}
								 )?.toHTMLString( {
									preserveWhiteSpace: true,
								} )
					) as string
				}
			/>
		</pre>
	);
}
