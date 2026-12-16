const {
	getTextContentFromNode,
} = require( '../utils/get-text-content-from-node' );
const {
	getTranslateFunctionName,
} = require( '../utils/get-translate-function-name' );
const {
	getTranslateFunctionArgs,
} = require( '../utils/get-translate-function-args' );
const {
	getSprintfPlaceholders,
} = require( '../utils/get-sprintf-placeholders' );

const PLURAL_FUNCTIONS = new Set( [ '_n', '_nx' ] );

const REGEXP_SELF_CLOSING_TAG = /<[a-zA-Z][\w-]*\s*\/>/;

/**
 * Returns whether a translatable string has a placeholder for the number: a
 * sprintf placeholder, or a self-closing tag that `createInterpolateElement()`
 * can replace with it.
 *
 * @param {string} string Translatable string.
 *
 * @return {boolean} Whether the string has a placeholder.
 */
function hasPlaceholder( string ) {
	return (
		REGEXP_SELF_CLOSING_TAG.test( string ) ||
		getSprintfPlaceholders( string ).length > 0
	);
}

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
	meta: {
		type: 'problem',
		schema: [],
		messages: {
			missingPlaceholder:
				'Plural translatable strings should include a placeholder for the number, such as %d. If the strings do not show the number, choose between them with a `1 === count` check instead.',
		},
	},
	create( context ) {
		return {
			CallExpression( node ) {
				const { callee, arguments: args } = node;

				const functionName = getTranslateFunctionName( callee );

				if ( ! PLURAL_FUNCTIONS.has( functionName ) ) {
					return;
				}

				const candidates = getTranslateFunctionArgs(
					functionName,
					args,
					false
				);

				if ( candidates.length < 2 ) {
					return;
				}

				const strings = candidates.map(
					( candidate ) =>
						candidate && getTextContentFromNode( candidate )
				);

				if (
					strings.some( ( string ) => typeof string !== 'string' )
				) {
					return;
				}

				if (
					/** @type {string[]} */ ( strings ).some( hasPlaceholder )
				) {
					return;
				}

				context.report( {
					node,
					messageId: 'missingPlaceholder',
				} );
			},
		};
	},
};
