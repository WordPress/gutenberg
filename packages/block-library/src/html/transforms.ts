import { createBlock, parse } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import { create } from '@wordpress/rich-text';
import type { HtmlAttributes } from './types';

const transforms = {
	from: [
		{
			type: 'block' as const,
			blocks: [ 'core/code' ],
			transform: ( { content: html }: { content?: string } ) => {
				// The code block may output HTML formatting, so convert it
				// to plain text, then parse it so any block delimiters become
				// editable inner blocks at their positions within the static
				// HTML, rather than inert comment text.
				const text = create( { html } ).text;
				const [ block ] = parse(
					`<!-- wp:html -->\n${ text }\n<!-- /wp:html -->`
				);

				return block ?? createBlock( 'core/html', {}, [], [ text ] );
			},
		},
	],
};

export default transforms as unknown as BlockType< HtmlAttributes >[ 'transforms' ];
