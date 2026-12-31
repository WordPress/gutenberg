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
const {
	getSprintfPlaceholders,
} = require( '../utils/get-sprintf-placeholders' );

/**
 * Returns a string without its sprintf placeholders. Escaped percent signs,
 * such as `%%`, are kept, since they are text.
 *
 * @param {string} string String.
 *
 * @return {string} String without placeholders.
 */
function removePlaceholders( string ) {
	let result = '';
	let lastIndex = 0;

	for ( const { start, end } of getSprintfPlaceholders( string ) ) {
		result += string.slice( lastIndex, start );
		lastIndex = end;
	}

	return result + string.slice( lastIndex );
}

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
	meta: {
		type: 'problem',
		schema: [],
		messages: {
			noPlaceholdersOnly:
				'Translatable strings should not contain nothing but placeholders',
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
					args
				);

				for ( const arg of candidates ) {
					const argumentString = arg && getTextContentFromNode( arg );
					if (
						typeof argumentString !== 'string' ||
						! argumentString
					) {
						continue;
					}

					if ( removePlaceholders( argumentString ).length > 0 ) {
						continue;
					}

					context.report( {
						node,
						messageId: 'noPlaceholdersOnly',
					} );
				}
			},
		};
	},
};
