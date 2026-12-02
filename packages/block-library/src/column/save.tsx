import clsx from 'clsx';
import type { BlockSaveProps } from '@wordpress/blocks';
import { useInnerBlocksProps, useBlockProps } from '@wordpress/block-editor';
import type { ColumnAttributes } from './types';

export default function save( {
	attributes,
}: BlockSaveProps< ColumnAttributes > ) {
	const { verticalAlignment, width } = attributes;

	const wrapperClasses = clsx( {
		[ `is-vertically-aligned-${ verticalAlignment }` ]: verticalAlignment,
	} );

	let style: { flexBasis: string | number } | undefined;

	if ( width && /\d/.test( String( width ) ) ) {
		// Numbers are handled for backward compatibility as they can be still provided with templates.
		let flexBasis = Number.isFinite( width ) ? width + '%' : width;
		// In some cases we need to round the width to a shorter float.
		if (
			! Number.isFinite( width ) &&
			( width as string )?.endsWith( '%' )
		) {
			const multiplier = 1000000000000;
			// Shrink the number back to a reasonable float.
			flexBasis =
				Math.round(
					Number.parseFloat( width as string ) * multiplier
				) /
					multiplier +
				'%';
		}
		style = { flexBasis };
	}

	const blockProps = useBlockProps.save( {
		className: wrapperClasses,
		style,
	} );
	const innerBlocksProps = useInnerBlocksProps.save( blockProps );

	return <div { ...innerBlocksProps } />;
}
