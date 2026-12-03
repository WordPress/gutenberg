import { createBlock, cloneBlock } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import type { BlockModule } from '../utils/types';
import type { ListItemAttributes } from './types';

const transforms = {
	to: [
		{
			type: 'block',
			blocks: [ 'core/paragraph' ],
			transform: (
				attributes: ListItemAttributes,
				innerBlocks: Block[] = []
			) => [
				createBlock( 'core/paragraph', attributes ),
				...innerBlocks.map( ( block ) => cloneBlock( block ) ),
			],
		},
	],
};

export default transforms as unknown as NonNullable<
	BlockModule< ListItemAttributes >[ 'settings' ]
>[ 'transforms' ];
