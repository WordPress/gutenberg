const { TRANSLATION_FUNCTIONS } = require( '../utils/constants' );
const {
	getTextContentFromNode,
} = require( '../utils/get-text-content-from-node' );
const {
	getTranslateFunctionName,
} = require( '../utils/get-translate-function-name' );
const {
	getTranslateFunctionArgs,
} = require( '../utils/get-translate-function-args' );

/**
 * Matches an opening tag without attributes at the start of a string, as
 * written for `createInterpolateElement()`, capturing the tag name. Elements
 * with attributes are not reported: their attributes may hold placeholders,
 * a link target or text that translators need to see.
 *
 * @type {RegExp}
 */
const REGEXP_OPENING_TAG = /^<([a-zA-Z][\w.-]*)>/;

/**
 * Returns the name of the element wrapping the whole string, or `null` if the
 * string is not wrapped in a single element without attributes.
 *
 * @param {string} string Translatable string.
 *
 * @return {?string} Name of the wrapping element.
 */
function getWrappingTagName( string ) {
	const openingTag = string.match( REGEXP_OPENING_TAG );

	if ( ! openingTag ) {
		return null;
	}

	const [ fullOpeningTag, tagName ] = openingTag;

	// Find the closing tag that matches the opening tag, allowing for nested
	// elements with the same name.
	const escapedTagName = tagName.replace( /[.-]/g, '\\$&' );
	const tagPattern = new RegExp(
		`<(/?)${ escapedTagName }(?=[\\s/>])[^>]*?(/?)>`,
		'g'
	);
	tagPattern.lastIndex = fullOpeningTag.length;

	let depth = 1;
	let match;
	while ( ( match = tagPattern.exec( string ) ) !== null ) {
		const [ tag, isClosing, isSelfClosing ] = match;

		if ( isSelfClosing ) {
			continue;
		}

		depth += isClosing ? -1 : 1;

		if ( depth === 0 ) {
			return match.index + tag.length === string.length ? tagName : null;
		}
	}

	return null;
}

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
	meta: {
		type: 'suggestion',
		schema: [],
		messages: {
			htmlWrapped:
				'Translatable strings should not be wrapped in HTML. Move the <{{ tagName }}> element outside of the translatable string.',
		},
	},
	create( context ) {
		return {
			CallExpression( node ) {
				const { callee, arguments: args } = node;

				const functionName = getTranslateFunctionName( callee );

				if ( ! TRANSLATION_FUNCTIONS.has( functionName ) ) {
					return;
				}

				const candidates = getTranslateFunctionArgs(
					functionName,
					args,
					false
				);

				for ( const candidate of candidates ) {
					if ( ! candidate ) {
						continue;
					}

					const string = getTextContentFromNode( candidate );

					if ( typeof string !== 'string' ) {
						continue;
					}

					const tagName = getWrappingTagName( string );

					if ( tagName ) {
						context.report( {
							node: candidate,
							messageId: 'htmlWrapped',
							data: { tagName },
						} );
					}
				}
			},
		};
	},
};
