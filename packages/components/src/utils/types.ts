export type ResponsiveCSSValue< T > = Array< T | undefined > | T;

/**
 * Widens a `string` or `number` literal type to its primitive type, such as
 * `'small' | 'large'` to `string`. Use it for value props whose type is
 * inferred from an options array, so that inline options do not narrow the
 * accepted values to the option literals.
 */
export type WidenOptionValue< T extends string | number > = T extends string
	? string
	: number;
