import { createBlock } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import type { VerseAttributes } from './types';

const transforms = {
	from: [
		{
			type: 'block',
			blocks: [ 'core/paragraph' ],
			transform: ( attributes: Record< string, unknown > ) =>
				createBlock( 'core/verse', attributes ),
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

export default transforms as unknown as BlockType< VerseAttributes >[ 'transforms' ];
