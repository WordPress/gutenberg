import { createBlock } from '@wordpress/blocks';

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
};

export default transforms;
