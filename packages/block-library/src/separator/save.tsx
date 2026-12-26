import clsx from 'clsx';
import {
	getColorClassName,
	useBlockProps,
	__experimentalGetColorClassesAndStyles as getColorClassesAndStyles,
} from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import type { SeparatorAttributes } from './types';
import { getGradientLineStyles } from './utils';

export default function separatorSave( {
	attributes,
}: BlockSaveProps< SeparatorAttributes > ) {
	const { backgroundColor, style, opacity, tagName: Tag } = attributes;
	const { background: customColor, gradient: customGradient } =
		( style as { color?: { background?: string; gradient?: string } } )
			?.color ?? {};
	const colorProps = getColorClassesAndStyles(
		attributes as Parameters< typeof getColorClassesAndStyles >[ 0 ]
	);
	// The hr support changing color using border-color, since border-color
	// is not yet supported in the color palette, we use background-color.

	// The dots styles uses text for the dots, to change those dots color is
	// using color, not backgroundColor.
	const colorClass = getColorClassName(
		'color',
		backgroundColor as string | undefined
	);

	const className = clsx(
		{
			'has-text-color': backgroundColor || customColor,
			[ colorClass! ]: colorClass,
			'has-css-opacity': opacity === 'css',
			'has-alpha-channel-opacity': opacity === 'alpha-channel',
		},
		colorProps.className
	);

	const styles = {
		backgroundColor: colorProps?.style?.backgroundColor,
		color: colorClass ? undefined : customColor,
		...( customGradient && getGradientLineStyles( customGradient ) ),
	};
	return (
		<Tag
			{ ...useBlockProps.save( {
				className,
				style: styles,
			} ) }
		/>
	);
}
