import { createBlock } from '@wordpress/blocks';
import type { BlockModule, StyledBlockAttributes } from '../utils/types';

const transforms: NonNullable< BlockModule[ 'settings' ] >[ 'transforms' ] = {
	to: [
		{
			type: 'block',
			blocks: [ 'core/post-comments-count' ],
			transform: ( attributes: Record< string, unknown > ) => {
				const { style } = attributes as StyledBlockAttributes;
				const textAlign = style?.typography?.textAlign;
				return createBlock( 'core/post-comments-count', {
					...( textAlign && {
						style: {
							typography: {
								textAlign,
							},
						},
					} ),
				} );
			},
		},
	],
};

export default transforms;
