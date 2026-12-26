import { createBlock } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import { normalizeSourceNewlines } from '../utils/normalize-source-newlines';
import type { PreformattedAttributes } from './types';

const transforms = {
	from: [
		{
			type: 'block',
			blocks: [ 'core/code', 'core/verse' ],
			transform: ( {
				content,
				anchor,
			}: {
				content?: string;
				anchor?: string;
			} ) =>
				createBlock( 'core/preformatted', {
					content,
					anchor,
				} ),
		},
		{
			type: 'block',
			blocks: [ 'core/paragraph' ],
			transform: ( {
				content,
				anchor,
			}: {
				content?: string;
				anchor?: string;
			} ) =>
				createBlock( 'core/preformatted', {
					content: normalizeSourceNewlines( content ),
					anchor,
				} ),
		},
		{
			type: 'raw',
			isMatch: ( node: Node ) =>
				node.nodeName === 'PRE' &&
				! (
					( node as Element ).children.length === 1 &&
					node.firstChild!.nodeName === 'CODE'
				),
			schema: ( {
				phrasingContentSchema,
			}: {
				phrasingContentSchema: unknown;
			} ) => ( {
				pre: {
					children: phrasingContentSchema,
				},
			} ),
		},
	],
	to: [
		{
			type: 'block',
			blocks: [ 'core/paragraph' ],
			transform: ( attributes: PreformattedAttributes ) =>
				createBlock( 'core/paragraph', attributes ),
		},
		{
			type: 'block',
			blocks: [ 'core/code' ],
			transform: ( attributes: PreformattedAttributes ) =>
				createBlock( 'core/code', attributes ),
		},
		{
			type: 'block',
			blocks: [ 'core/verse' ],
			transform: ( attributes: PreformattedAttributes ) =>
				createBlock( 'core/verse', attributes ),
		},
	],
};

export default transforms as BlockType< PreformattedAttributes >[ 'transforms' ];
