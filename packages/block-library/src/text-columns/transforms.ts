import { createBlock } from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import type { TextColumnsAttributes } from './types';

const transforms: BlockType< TextColumnsAttributes >[ 'transforms' ] = {
	to: [
		{
			type: 'block',
			blocks: [ 'core/columns' ],
			transform: ( {
				className,
				columns,
				content,
				width,
			}: TextColumnsAttributes ) =>
				createBlock(
					'core/columns',
					{
						align:
							'wide' === width || 'full' === width
								? width
								: undefined,
						className,
						columns,
					},
					content.map( ( { children } ) =>
						createBlock( 'core/column', {}, [
							createBlock( 'core/paragraph', {
								content: children,
							} ),
						] )
					)
				),
		},
	],
} as unknown as BlockType< TextColumnsAttributes >[ 'transforms' ];

export default transforms;
