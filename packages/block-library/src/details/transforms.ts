import {
	createBlock,
	cloneSanitizedBlock,
	privateApis as blocksPrivateApis,
} from '@wordpress/blocks';
import type { Block, BlockType } from '@wordpress/blocks';
import type { DetailsAttributes } from './types';
import { unlock } from '../lock-unlock';

const { isBlockAllowedInParent } = unlock( blocksPrivateApis );

const transforms = {
	from: [
		{
			type: 'block',
			isMultiBlock: true,
			blocks: [ '*' ],
			isMatch( _attributes: unknown, blocks: Block[] ) {
				return (
					! (
						blocks.length === 1 &&
						blocks[ 0 ].name === 'core/details'
					) &&
					blocks.every( ( { name } ) =>
						isBlockAllowedInParent( name, 'core/details' )
					)
				);
			},
			__experimentalConvert( blocks: Block[] ) {
				return createBlock(
					'core/details',
					{},
					blocks.map( ( block ) => cloneSanitizedBlock( block ) )
				);
			},
		},
	],
} as unknown as BlockType< DetailsAttributes >[ 'transforms' ];

export default transforms;
