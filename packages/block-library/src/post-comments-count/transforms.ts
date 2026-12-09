import { createBlock } from '@wordpress/blocks';
import type { BlockModule, StyledBlockAttributes } from '../utils/types';

const transforms: NonNullable< BlockModule[ 'settings' ] >[ 'transforms' ] = {
	to: [
		{
			type: 'block',
			blocks: [ 'core/post-comments-link' ],
			transform: ( attributes: Record< string, unknown > ) => {
				const { style } = attributes as StyledBlockAttributes;
				const textAlign = style?.typography?.textAlign;
				return createBlock( 'core/post-comments-link', {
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
