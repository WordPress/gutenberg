import clsx from 'clsx';
import type { BlockEditProps } from '@wordpress/blocks';
import { useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';
import type { ButtonsAttributes } from './types';

const DEFAULT_BLOCK = {
	name: 'core/button',
};

function ButtonsEdit( {
	attributes,
	className,
}: BlockEditProps< ButtonsAttributes > ) {
	const { fontSize, layout, style } = attributes;
	const blockProps = useBlockProps( {
		className: clsx( className, {
			'has-custom-font-size': fontSize || style?.typography?.fontSize,
		} ),
	} );

	const innerBlocksProps = useInnerBlocksProps( blockProps, {
		defaultBlock: DEFAULT_BLOCK,
		orientation: layout?.orientation ?? 'horizontal',
	} );

	return <div { ...innerBlocksProps } />;
}

export default ButtonsEdit;
