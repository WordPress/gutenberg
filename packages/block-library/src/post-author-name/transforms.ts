import { createBlock } from '@wordpress/blocks';
import type { BlockModule } from '../utils/types';
import type { PostAuthorNameAttributes } from './types';

const transforms: NonNullable<
	BlockModule< PostAuthorNameAttributes >[ 'settings' ]
>[ 'transforms' ] = {
	from: [
		{
			type: 'block',
			blocks: [ 'core/post-author' ],
			transform: ( attributes ) => {
				const { textAlign } = attributes as PostAuthorNameAttributes;
				return createBlock( 'core/post-author-name', {
					style: { typography: { textAlign } },
				} );
			},
		},
	],
};

export default transforms;
