import { createBlock } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';

const transforms: BlockType[ 'transforms' ] = {
	from: [
		{
			type: 'raw',
			schema: {
				'wp-block': { attributes: [ 'data-block' ] },
			},
			isMatch: ( node ) =>
				( node as HTMLElement ).dataset &&
				( node as HTMLElement ).dataset.block === 'core/nextpage',
			transform() {
				return createBlock( 'core/nextpage', {} );
			},
		},
	],
};

export default transforms;
