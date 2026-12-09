import { createBlock, type BlockType } from '@wordpress/blocks';
import type { SiteTitleAttributes } from './types';

const transforms: BlockType< SiteTitleAttributes >[ 'transforms' ] = {
	to: [
		{
			type: 'block',
			blocks: [ 'core/site-logo' ],
			transform: ( attributes ) => {
				const { isLink, linkTarget } =
					attributes as SiteTitleAttributes;
				return createBlock( 'core/site-logo', {
					isLink,
					linkTarget,
				} );
			},
		},
	],
};

export default transforms;
