import { useBlockProps } from '@wordpress/block-editor';
import type { BlockDeprecation } from '@wordpress/blocks';
import type { DeprecatedSpacerAttributes, SpacerAttributes } from './types';

const deprecated: BlockDeprecation<
	SpacerAttributes,
	DeprecatedSpacerAttributes
>[] = [
	{
		attributes: {
			height: {
				type: 'number',
				default: 100,
			},
			width: {
				type: 'number',
			},
		},
		migrate( attributes ) {
			const { height, width } = attributes;
			return {
				...attributes,
				width: width !== undefined ? `${ width }px` : undefined,
				height:
					height !== undefined
						? `${ height }px`
						: ( undefined as unknown as string ),
			};
		},
		save( { attributes } ) {
			return (
				<div
					{ ...useBlockProps.save( {
						style: {
							height: attributes.height,
							width: attributes.width,
						},
						'aria-hidden': true,
					} ) }
				/>
			);
		},
	},
];

export default deprecated;
