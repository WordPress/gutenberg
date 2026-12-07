import { createBlock } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import type { SpacerAttributes } from './types';

const transforms = {
	to: [
		{
			type: 'block',
			blocks: [ 'core/separator' ], // Transform to Separator.
			transform: ( { anchor }: { anchor?: string } ) => {
				return createBlock( 'core/separator', {
					anchor: anchor || undefined,
				} );
			},
		},
	],
} as BlockType< SpacerAttributes >[ 'transforms' ];

export default transforms;
