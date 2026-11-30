import { createBlock } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import type { SpacerAttributes } from './types';

const transforms: BlockType< SpacerAttributes >[ 'transforms' ] = {
	to: [
		{
			type: 'block' as const,
			blocks: [ 'core/separator' ], // Transform to Separator.
			transform: ( { anchor }: { anchor?: string } ) => {
				return createBlock( 'core/separator', {
					anchor: anchor || undefined,
				} );
			},
		},
	],
} as unknown as BlockType< SpacerAttributes >[ 'transforms' ];

export default transforms;
