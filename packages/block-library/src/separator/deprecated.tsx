import clsx from 'clsx';
import {
	getColorClassName,
	useBlockProps,
	__experimentalGetColorClassesAndStyles as getColorClassesAndStyles,
} from '@wordpress/block-editor';
import type { BlockDeprecation } from '@wordpress/blocks';
import type {
	DeprecatedSeparatorAttributes,
	SeparatorAttributes,
} from './types';

const v1: BlockDeprecation<
	SeparatorAttributes,
	DeprecatedSeparatorAttributes
> = {
	attributes: {
		color: {
			type: 'string',
		},
		customColor: {
			type: 'string',
		},
	},
	save( { attributes } ) {
		const { color, customColor } = attributes;

		// the hr support changing color using border-color, since border-color
		// is not yet supported in the color palette, we use background-color
		const backgroundClass = getColorClassName( 'background-color', color );
		// the dots styles uses text for the dots, to change those dots color is
		// using color, not backgroundColor
		const colorClass = getColorClassName( 'color', color );

		const className = clsx( {
			'has-text-color has-background': color || customColor,
			[ backgroundClass! ]: backgroundClass,
			[ colorClass! ]: colorClass,
		} );

		const style = {
			backgroundColor: backgroundClass ? undefined : customColor,
			color: colorClass ? undefined : customColor,
		};

		return <hr { ...useBlockProps.save( { className, style } ) } />;
	},
	migrate( attributes ) {
		const { color, customColor, ...restAttributes } = attributes;
		return {
			...restAttributes,
			backgroundColor: color ? color : undefined,
			opacity: 'css',
			style: customColor
				? { color: { background: customColor } }
				: undefined,
			tagName: 'hr',
		};
	},
};

// Custom gradients were not saved to the markup.
const v2: BlockDeprecation< SeparatorAttributes > = {
	attributes: {
		opacity: {
			type: 'string',
			default: 'alpha-channel',
		},
		tagName: {
			type: 'string',
			enum: [ 'hr', 'div' ],
			default: 'hr',
		},
	},
	supports: {
		anchor: true,
		align: [ 'center', 'wide', 'full' ],
		color: {
			enableContrastChecker: false,
			__experimentalSkipSerialization: true,
			gradients: true,
			background: true,
			text: false,
		},
		spacing: {
			margin: [ 'top', 'bottom' ],
		},
	},
	save( { attributes } ) {
		const { backgroundColor, style, opacity, tagName } = attributes;
		const Tag = tagName as 'hr' | 'div';
		const customColor = (
			style as { color?: { background?: string } } | undefined
		 )?.color?.background;
		const colorProps = getColorClassesAndStyles(
			attributes as Parameters< typeof getColorClassesAndStyles >[ 0 ]
		);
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
		};
		return (
			<Tag
				{ ...useBlockProps.save( {
					className,
					style: styles,
				} ) }
			/>
		);
	},
};

export default [ v2, v1 ];
