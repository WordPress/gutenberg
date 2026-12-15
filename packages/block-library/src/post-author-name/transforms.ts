import { createBlock } from '@wordpress/blocks';
import type { BlockModule } from '../utils/types';
import type { PostAuthorAttributes } from '../post-author/types';
import type { PostAuthorNameAttributes } from './types';

const transforms: NonNullable<
	BlockModule< PostAuthorNameAttributes >[ 'settings' ]
>[ 'transforms' ] = {
	from: [
		{
			type: 'block',
			blocks: [ 'core/post-author' ],
			transform: ( attributes ) => {
				const { textAlign, isLink, linkTarget } =
					attributes as PostAuthorAttributes;
				return createBlock( 'core/post-author-name', {
					isLink,
					linkTarget,
					style: { typography: { textAlign } },
				} );
			},
		},
	],
};

export default transforms;
