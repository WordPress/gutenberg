import type { CSSProperties } from 'react';

type BoxVariant = 'margin' | 'padding';
export interface Box< T extends BoxVariant | undefined = undefined > {
	top?: CSSProperties[ T extends undefined ? 'top' : `${ T }Top` ];
	right?: CSSProperties[ T extends undefined ? 'right' : `${ T }Right` ];
	bottom?: CSSProperties[ T extends undefined ? 'bottom' : `${ T }Bottom` ];
	left?: CSSProperties[ T extends undefined ? 'left' : `${ T }Left` ];
}

export type BoxEdge = 'top' | 'right' | 'bottom' | 'left';

// `T` is one of the values in `BorderIndividualProperty`. The expected CSSProperties key is something like `borderTopColor`.
export interface BorderIndividualStyles< T extends BoxEdge > {
	color?: CSSProperties[ `border${ Capitalize< T > }Color` ];
	style?: CSSProperties[ `border${ Capitalize< T > }Style` ];
	width?: CSSProperties[ `border${ Capitalize< T > }Width` ];
}

/**
 * A style object — for example a block's `attributes.style` or the top-level
 * styles in `theme.json`. Groups visual style properties such as color,
 * typography, spacing, dimensions, borders, backgrounds and element styles,
 * and is the input `compileCSS` and `getCSSRules` turn into CSS.
 */
export interface Style {
	background?: {
		backgroundImage?:
			| { url?: CSSProperties[ 'backgroundImage' ]; source?: string }
			| CSSProperties[ 'backgroundImage' ];
		backgroundPosition?: CSSProperties[ 'backgroundPosition' ];
		backgroundRepeat?: CSSProperties[ 'backgroundRepeat' ];
		backgroundSize?: CSSProperties[ 'backgroundSize' ];
		backgroundAttachment?: CSSProperties[ 'backgroundAttachment' ];
		gradient?: CSSProperties[ 'backgroundImage' ];
		backgroundClip?: CSSProperties[ 'backgroundClip' ];
	};
	border?: {
		color?: CSSProperties[ 'borderColor' ];
		radius?:
			| CSSProperties[ 'borderRadius' ]
			| {
					topLeft?: CSSProperties[ 'borderTopLeftRadius' ];
					topRight?: CSSProperties[ 'borderTopRightRadius' ];
					bottomLeft?: CSSProperties[ 'borderBottomLeftRadius' ];
					bottomRight?: CSSProperties[ 'borderBottomLeftRadius' ];
			  };
		style?: CSSProperties[ 'borderStyle' ];
		width?: CSSProperties[ 'borderWidth' ];
		top?: BorderIndividualStyles< 'top' >;
		right?: BorderIndividualStyles< 'right' >;
		bottom?: BorderIndividualStyles< 'bottom' >;
		left?: BorderIndividualStyles< 'left' >;
	};
	dimensions?: {
		aspectRatio?: CSSProperties[ 'aspectRatio' ];
		height?: CSSProperties[ 'height' ];
		minHeight?: CSSProperties[ 'minHeight' ];
		minWidth?: CSSProperties[ 'minWidth' ];
		objectFit?: CSSProperties[ 'objectFit' ];
		width?: CSSProperties[ 'width' ];
	};
	outline?: {
		color?: CSSProperties[ 'outlineColor' ];
		offset?: CSSProperties[ 'outlineOffset' ];
		style?: CSSProperties[ 'outlineStyle' ];
		width?: CSSProperties[ 'outlineWidth' ];
	};
	shadow?: CSSProperties[ 'boxShadow' ];
	spacing?: {
		margin?: CSSProperties[ 'margin' ] | Box< 'margin' >;
		padding?: CSSProperties[ 'padding' ] | Box< 'padding' >;
	};
	transform?: {
		rotate?: CSSProperties[ 'rotate' ];
		translate?: {
			x?: string;
			y?: string;
		};
		scale?: number | string;
	};
	typography?: {
		fontSize?: CSSProperties[ 'fontSize' ];
		fontFamily?: CSSProperties[ 'fontFamily' ];
		fontWeight?: CSSProperties[ 'fontWeight' ];
		fontStyle?: CSSProperties[ 'fontStyle' ];
		letterSpacing?: CSSProperties[ 'letterSpacing' ];
		lineHeight?: CSSProperties[ 'lineHeight' ];
		textColumns?: CSSProperties[ 'columnCount' ];
		textDecoration?: CSSProperties[ 'textDecoration' ];
		textDecorationColor?: CSSProperties[ 'textDecorationColor' ];
		textDecorationStyle?: CSSProperties[ 'textDecorationStyle' ];
		textDecorationThickness?: CSSProperties[ 'textDecorationThickness' ];
		textUnderlineOffset?: CSSProperties[ 'textUnderlineOffset' ];
		textIndent?: CSSProperties[ 'textIndent' ];
		textShadow?: CSSProperties[ 'textShadow' ];
		textTransform?: CSSProperties[ 'textTransform' ];
		textWrap?: CSSProperties[ 'textWrap' ];
		writingMode?: CSSProperties[ 'writingMode' ];
	};
	color?: {
		text?: CSSProperties[ 'color' ];
		background?: CSSProperties[ 'backgroundColor' ];
		gradient?: CSSProperties[ 'background' ];
	};
	elements?: {
		link?: {
			color?: {
				text?: CSSProperties[ 'color' ];
			};
		};
	};
}

export interface CssRulesKeys {
	default: string;
	individual: string;
}

/**
 * Options that adjust how styles are generated — notably the CSS `selector` to
 * scope the output to. With no selector, declarations are returned inline.
 */
export interface StyleOptions {
	/**
	 * CSS selector for the generated style.
	 */
	selector?: string;
}

/**
 * A single generated CSS rule: an optional `selector`, the `value`, and the
 * `key` in React/JS style-attribute format (e.g. `paddingTop` rather than
 * `padding-top`).
 */
export interface GeneratedCSSRule {
	selector?: string;
	value: string | unknown;
	/**
	 * The CSS key in JS style attribute format, compatible with React.
	 * E.g. `paddingTop` instead of `padding-top`.
	 */
	key: string;
}

export interface GenerateFunction {
	( style: Style, options: StyleOptions ): GeneratedCSSRule[];
}

export interface StyleDefinition {
	name: string;
	generate?: GenerateFunction;
}
