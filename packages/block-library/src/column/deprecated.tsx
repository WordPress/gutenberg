import clsx from 'clsx';
import type { BlockAttribute, BlockDeprecation } from '@wordpress/blocks';
import { InnerBlocks } from '@wordpress/block-editor';
import type { ColumnAttributes } from './types';

interface V1ColumnAttributes extends Omit< ColumnAttributes, 'width' > {
	width?: number;
}

const deprecated: BlockDeprecation< ColumnAttributes, V1ColumnAttributes >[] = [
	{
		attributes: {
			verticalAlignment: {
				type: 'string',
			},
			width: {
				type: 'number',
				min: 0,
				max: 100,
			} as BlockAttribute,
		},
		isEligible( { width } ) {
			return isFinite( width! );
		},
		migrate( attributes ) {
			return {
				...attributes,
				width: `${ attributes.width }%`,
			};
		},
		save( { attributes } ) {
			const { verticalAlignment, width } = attributes;

			const wrapperClasses = clsx( {
				[ `is-vertically-aligned-${ verticalAlignment }` ]:
					verticalAlignment,
			} );

			const style = { flexBasis: width + '%' };

			return (
				<div className={ wrapperClasses } style={ style }>
					<InnerBlocks.Content />
				</div>
			);
		},
	},
];

export default deprecated;
