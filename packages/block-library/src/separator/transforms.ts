import {
	createBlock,
	getBlockVariations,
	getDefaultBlockName,
} from '@wordpress/blocks';
import type { BlockType } from '@wordpress/blocks';
import type { SeparatorAttributes } from './types';

const transforms = {
	from: [
		{
			type: 'input' as const,
			regExp: /^-{3,}$/,
			transform: () => {
				// Check for default variation to apply default variation attributes.
				const defaultVariation = getBlockVariations(
					'core/separator'
				)?.find( ( variation ) => variation.isDefault );

				return [
					createBlock(
						'core/separator',
						defaultVariation?.attributes ?? {}
					),
					createBlock( getDefaultBlockName()! ),
				];
			},
		},
		{
			type: 'raw' as const,
			selector: 'hr',
			schema: {
				hr: {},
			},
		},
	],
	to: [
		{
			type: 'block' as const,
			blocks: [ 'core/spacer' ], // Transform to Spacer.
			transform: ( { anchor }: { anchor?: string } ) => {
				return createBlock( 'core/spacer', {
					anchor: anchor || undefined,
				} );
			},
		},
	],
} as unknown as BlockType< SeparatorAttributes >[ 'transforms' ];

export default transforms;
