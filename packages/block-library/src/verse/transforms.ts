import { createBlock } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import { normalizeSourceNewlines } from '../utils/normalize-source-newlines';
import type { VerseAttributes } from './types';

const transforms = {
	from: [
		{
			type: 'block',
			blocks: [ 'core/paragraph' ],
			transform: ( attributes: Record< string, unknown > ) =>
				createBlock( 'core/verse', {
					...attributes,
					content: normalizeSourceNewlines( attributes.content ),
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
