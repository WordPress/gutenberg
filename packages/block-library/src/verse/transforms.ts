import { createBlock } from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import type { BlockType } from '@wordpress/blocks';
import type { VerseAttributes } from './types';

// A newline after a `<br>` (as classic content has) renders as a second line
// break inside the preformatted verse block. Only the original markup keeps
// it, so rebuild the content from that markup.
function stripNewlinesAfterBreaks< T >( content: T ): T | RichTextData {
	if ( content === undefined || content === null ) {
		return content;
	}
	const html = String( content );
	const stripped = html.replace( /<br\s*\/?>[ \t]*\r?\n/gi, '<br>' );
	return stripped === html
		? content
		: RichTextData.fromHTMLString( stripped );
}

const transforms = {
	from: [
		{
			type: 'block',
			blocks: [ 'core/paragraph' ],
			transform: ( attributes: Record< string, unknown > ) =>
				createBlock( 'core/verse', {
					...attributes,
					content: stripNewlinesAfterBreaks( attributes.content ),
				} ),
		},
	],
	to: [
		{
			type: 'block',
			blocks: [ 'core/paragraph' ],
			transform: ( attributes: Record< string, unknown > ) =>
				createBlock( 'core/paragraph', attributes ),
		},
	],
};

export default transforms as BlockType< VerseAttributes >[ 'transforms' ];
