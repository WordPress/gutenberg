import scss from 'postcss-scss';
import valueParser from 'postcss-value-parser';
import { getContext } from './context.ts';
import type { ColorContext } from './context.ts';

/** The property segment of a color token, such as `background`. */
export type TokenProperty = 'foreground' | 'background' | 'stroke';

/**
 * A hardcoded color. It covers the part of the value that holds the color,
 * such as `var(--x, #fff)` in `outline: 1px solid var(--x, #fff)`, so a
 * suggestion can replace that part alone.
 */
export type Finding = {
	line: number;
	column: number;
	/** The column after the color, so `[column, endColumn)` covers it. */
	endColumn: number;
	/** The source line that holds the color. */
	sourceLine: string;
	/**
	 * What the model reads, or `undefined` when the color spans lines or the
	 * declaration is not in a rule.
	 */
	context: ColorContext | undefined;
};

const COLOR_FUNCTIONS = new Set( [
	'rgb',
	'rgba',
	'hsl',
	'hsla',
	'hwb',
	'lab',
	'lch',
	'oklab',
	'oklch',
	'color',
	'color-mix',
] );

/**
 * The color variables of `@wordpress/base-styles/colors`. Each one is a fixed
 * color, which does not follow the theme.
 */
const BASE_STYLES_COLOR_VARIABLE =
	/^\$(black|white|gray-\d+|alert-(yellow|red|green)|(dark|medium|light)-gray-placeholder|dark-theme-focus)$/;

/**
 * Gives the property segment of the color tokens that can replace a color in
 * a CSS property, such as `background` for `background-color`.
 *
 * @param property CSS property.
 * @return Token property, or `undefined` when no color token sets it.
 */
export function getTokenProperty(
	property: string
): TokenProperty | undefined {
	if ( /^(color|fill)$/.test( property ) ) {
		return 'foreground';
	}
	if ( /^background(-color)?$/.test( property ) ) {
		return 'background';
	}
	if (
		/^(stroke|(border|outline)(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?)$/.test(
			property
		)
	) {
		return 'stroke';
	}
	return undefined;
}

/**
 * @param node Value node.
 * @return Whether the node is or contains a hardcoded color.
 */
function hasHardcodedColor( node: valueParser.Node ): boolean {
	if ( node.type === 'word' ) {
		return (
			/^#[0-9a-f]{3,8}$/i.test( node.value ) ||
			BASE_STYLES_COLOR_VARIABLE.test( node.value )
		);
	}
	if ( node.type === 'function' ) {
		// A gradient draws a pattern, which no single color token can replace.
		if ( /gradient$/i.test( node.value ) ) {
			return false;
		}
		return (
			COLOR_FUNCTIONS.has( node.value.toLowerCase() ) ||
			node.nodes.some( hasHardcodedColor )
		);
	}
	return false;
}

/**
 * Finds the hardcoded colors in a stylesheet, and collects the context of each
 * one.
 *
 * @param code Stylesheet content.
 * @param file Path of the stylesheet, from the repository root.
 * @return Findings.
 */
export function findHardcodedColors( code: string, file: string ): Finding[] {
	const root = scss.parse( code );
	const lines = code.split( '\n' );
	const findings: Finding[] = [];

	root.walkDecls( ( decl ) => {
		if (
			! getTokenProperty( decl.prop ) ||
			decl.value.includes( '--wpds-color-' )
		) {
			return;
		}

		const valueIndex =
			decl.prop.length + ( decl.raws.between ?? '' ).length;

		for ( const node of valueParser( decl.value ).nodes ) {
			if ( ! hasHardcodedColor( node ) ) {
				continue;
			}

			const { start, end } = decl.rangeBy( {
				index: valueIndex + node.sourceIndex,
				endIndex: valueIndex + node.sourceEndIndex,
			} );
			const sourceLine = lines[ start.line - 1 ];
			findings.push( {
				line: start.line,
				column: start.column,
				endColumn: end.column,
				sourceLine,
				context:
					start.line === end.line && decl.parent?.type === 'rule'
						? getContext(
								root,
								decl,
								file,
								sourceLine.slice(
									start.column - 1,
									end.column - 1
								)
							)
						: undefined,
			} );
		}
	} );

	return findings;
}
