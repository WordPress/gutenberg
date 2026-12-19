import { readFileSync } from 'node:fs';
import type { Container, Declaration, Root, Rule } from 'postcss';

/**
 * What the model reads about one hardcoded color.
 */
export type ColorContext = {
	/** Path of the stylesheet, from the repository root. */
	file: string;
	/** The CSS property that sets the color. */
	property: string;
	/** The part of the value that holds the color. */
	hardcodedValue: string;
	/** The value of each `@wordpress/base-styles` color variable it uses. */
	scssVariables?: Record< string, string >;
	/** The selector of the rule, with SCSS nesting expanded. */
	selector: string;
	declarationsInRule: string[];
	/** The rule around the rule, such as the base state of a `:hover` rule. */
	parentRule?: { selector: string; declarations: string[] };
	/** The color tokens that the rest of the file uses, by selector. */
	colorTokensInFile: string[];
};

/**
 * The values of the `@wordpress/base-styles` color variables, so the model can
 * see the color behind a name such as `$gray-300`.
 */
const BASE_STYLES_COLORS: Record< string, string > = {};
for ( const [ , name, value ] of readFileSync(
	new URL( '../../../packages/base-styles/_colors.scss', import.meta.url ),
	'utf8'
).matchAll( /^(\$[a-z0-9-]+)\s*:\s*([^;]+);/gm ) ) {
	BASE_STYLES_COLORS[ name ] = value.replace(
		/\$[a-z0-9-]+/g,
		( reference ) => BASE_STYLES_COLORS[ reference ] ?? reference
	);
}

/**
 * Resolves the full selector of a rule, with SCSS nesting expanded.
 *
 * @param rule Rule.
 * @return Selector.
 */
function resolveSelector( rule: Rule ): string {
	let selectors = rule.selectors;
	for (
		let node = rule.parent;
		node && node.type !== 'root';
		node = node.parent
	) {
		if ( node.type !== 'rule' ) {
			continue;
		}
		selectors = ( node as Rule ).selectors.flatMap( ( outer ) =>
			selectors.map( ( inner ) =>
				inner.includes( '&' )
					? inner.replaceAll( '&', outer )
					: `${ outer } ${ inner }`
			)
		);
	}
	return selectors.join( ', ' );
}

/**
 * The declarations of a rule, without its nested rules.
 *
 * @param rule Rule.
 * @return Declarations as `property: value`.
 */
function getOwnDeclarations( rule: Container ): string[] {
	return ( rule.nodes ?? [] )
		.filter( ( node ): node is Declaration => node.type === 'decl' )
		.map( ( decl ) => `${ decl.prop }: ${ decl.value }` );
}

/**
 * Collects what the model reads about one hardcoded color: the stylesheet
 * rule that holds it, the rule around that, and the color tokens that the
 * rest of the file uses.
 *
 * @param root           Stylesheet.
 * @param declaration    Declaration that holds the color. Its parent must be
 *                       a rule.
 * @param file           Path of the stylesheet, from the repository root.
 * @param hardcodedValue The part of the value that holds the color.
 * @return Context.
 */
export function getContext(
	root: Root,
	declaration: Declaration,
	file: string,
	hardcodedValue: string
): ColorContext {
	const rule = declaration.parent as Rule;
	const parent =
		rule.parent?.type === 'rule' ? ( rule.parent as Rule ) : undefined;

	const colorTokensInFile: string[] = [];
	root.walkDecls( ( decl ) => {
		if (
			decl.value.includes( '--wpds-color-' ) &&
			decl.parent?.type === 'rule'
		) {
			colorTokensInFile.push(
				`${ resolveSelector( decl.parent as Rule ) } { ${
					decl.prop
				}: ${ decl.value } }`
			);
		}
	} );

	const scssVariables = Object.fromEntries(
		( hardcodedValue.match( /\$[a-z0-9-]+/g ) ?? [] )
			.filter( ( name ) => name in BASE_STYLES_COLORS )
			.map( ( name ) => [ name, BASE_STYLES_COLORS[ name ] ] )
	);

	return {
		file,
		property: declaration.prop,
		hardcodedValue,
		...( Object.keys( scssVariables ).length && { scssVariables } ),
		selector: resolveSelector( rule ),
		declarationsInRule: getOwnDeclarations( rule ),
		...( parent && {
			parentRule: {
				selector: resolveSelector( parent ),
				declarations: getOwnDeclarations( parent ),
			},
		} ),
		colorTokensInFile,
	};
}
