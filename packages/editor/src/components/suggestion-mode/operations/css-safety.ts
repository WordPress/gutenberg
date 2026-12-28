/**
 * The CSS check applied to values a suggestion proposes, which another
 * author wrote and a reviewer's decision writes into content.
 */
import { decodeEntities } from '@wordpress/html-entities';

/**
 * What lets a value leave the style it is written into, or load a resource:
 * a rule, a comment, an escape, a `url()`.
 */
const CSS_ESCAPE = String.raw`[{}<>\\]|\/\*|url\s*\(|expression\s*\(|@import`;

/**
 * What lets a `style` value leave the declaration it is written into: the
 * above, or a second declaration.
 */
const DECLARATION_BREAKOUT = new RegExp( `;|${ CSS_ESCAPE }`, 'i' );

/**
 * What a list of declarations may not hold. Its declarations are not known
 * by property, so the functions that load a resource without `url()` and a
 * script URL in place of a declaration are refused too.
 */
const DECLARATION_LIST_BREAKOUT = new RegExp(
	`${ CSS_ESCAPE }|(?:image|image-set|src)\\s*\\(|(?:^|;)\\s*(?:javascript|vbscript|data)\\s*:`,
	'i'
);

/**
 * What lets a URL in a `style` leave the quoted `url()` it is written into (a
 * quote, an escape, a control character), and what a filter that splits a
 * style into declarations and rules would cut it at.
 */
const URL_BREAKOUT = /[;{}<>\\'"\u0000-\u001f\u007f]/;

/** Characters a browser may skip inside a keyword. */
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000b\u000e-\u001f\u007f]/g;

/** An HTML character reference. */
const ENTITY = /&(?:[a-z][a-z0-9]*|#[0-9]+|#x[0-9a-f]+);/gi;

/**
 * Whether a CSS string matches a breakout pattern.
 *
 * The server stores a suggestion from a user without `unfiltered_html` with
 * its ampersands encoded (`Smith &amp; Sons`), and judges that value with
 * its entities decoded. Accept applies it decoded too (`applyOperations`),
 * so that is the value judged here, and no entity's `;` reaches the CSS.
 * The value is also read with its entities left out, so markup the decoding
 * would drop is still refused.
 *
 * @param value   Proposed string.
 * @param pattern Breakout pattern.
 * @return True when it does.
 */
function matches( value: string, pattern: RegExp ): boolean {
	return (
		pattern.test( decodeEntities( value ) ) ||
		pattern.test( value.replace( ENTITY, '' ) )
	);
}

/**
 * Whether the value of one declaration would not stay inside it.
 *
 * @param value Proposed value.
 * @param isUrl Whether it is a URL, written inside a quoted `url()`.
 * @return True when it would leave its declaration.
 */
export function leavesDeclaration( value: string, isUrl: boolean ): boolean {
	return matches( value, isUrl ? URL_BREAKOUT : DECLARATION_BREAKOUT );
}

/**
 * Whether the value of a `style` HTML attribute, any number of declarations,
 * holds anything but plain declarations.
 *
 * @param value Proposed `style` attribute.
 * @return True when it does.
 */
export function hasUnsafeDeclarations( value: string ): boolean {
	return (
		matches( value, DECLARATION_LIST_BREAKOUT ) ||
		matches(
			value.replace( CONTROL_CHARACTERS, '' ),
			DECLARATION_LIST_BREAKOUT
		)
	);
}
