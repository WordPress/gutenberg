import { createBlock } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';

const transforms = {
	to: [
		{
			type: 'block',
			blocks: [ 'core/description-detail' ],
			transform: ( attributes: Record< string, unknown > ) =>
				createBlock( 'core/description-detail', attributes ),
		},
	],
};

export default transforms as unknown as BlockType[ 'transforms' ];
