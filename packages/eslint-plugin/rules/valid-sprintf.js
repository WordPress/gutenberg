const {
	getTranslateFunctionName,
} = require( '../utils/get-translate-function-name' );
const {
	getTranslateFunctionArgs,
} = require( '../utils/get-translate-function-args' );
const {
	getTextContentFromNode,
} = require( '../utils/get-text-content-from-node' );
const {
	getSprintfPlaceholders,
	getSprintfArgumentPositions,
} = require( '../utils/get-sprintf-placeholders' );

/**
 * Returns the number of arguments passed to sprintf after the format string,
 * or `null` if it cannot be known.
 *
 * A single array argument is used as the list of arguments, as in
 * `sprintf( format, [ a, b ] )` or `sprintf( format, values )`. An array
 * literal is counted. A single variable or property, which may hold such an
 * array, is not: the count is unknown. TypeScript checks it in typed code.
 * Any other single argument, such as a string or a call, counts as one value.
 *
 * @param {import('estree').CallExpression['arguments']} args Argument nodes after the format string.
 *
 * @return {?number} Number of arguments.
 */
function getArgumentCount( args ) {
	if ( args.some( ( arg ) => arg.type === 'SpreadElement' ) ) {
		return null;
	}

	if ( args.length === 1 ) {
		const [ arg ] = args;

		if ( arg.type === 'ArrayExpression' ) {
			return arg.elements.some(
				( element ) => ! element || element.type === 'SpreadElement'
			)
				? null
				: arg.elements.length;
		}

		if (
			arg.type === 'Identifier' ||
			arg.type === 'MemberExpression' ||
			arg.type === 'ChainExpression'
		) {
			return null;
		}
	}

	return args.length;
}

/**
 * Returns a sorted list of keys identifying the argument and conversion type
 * of each placeholder, so that `%1$d %2$s` and `%2$s %1$d` compare as equal.
 *
 * @param {import('../utils/get-sprintf-placeholders').SprintfPlaceholder[]} placeholders Placeholders.
 *
 * @return {string[]} Sorted keys.
 */
function getPlaceholderKeys( placeholders ) {
	const { positions } = getSprintfArgumentPositions( placeholders );

	return placeholders
		.map(
			( { name, type }, index ) =>
				`${ name ?? positions[ index ] }:${ type }`
		)
		.sort();
}

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
	meta: {
		type: 'problem',
		schema: [],
		messages: {
			noFormatString: 'sprintf must be called with a format string',
			invalidFormatString:
				'sprintf must be called with a valid format string',
			noPlaceholderArgs:
				'sprintf must be called with placeholder value argument(s)',
			noPlaceholders:
				'sprintf format string must contain at least one placeholder',
			placeholderMismatch:
				'sprintf format string options must have the same number of placeholders',
			noOrderedPlaceholders:
				'Multiple sprintf placeholders should be ordered, such as %1$s and %2$s, so translators can change their order.',
			pluralPlaceholderMismatch:
				'The singular and plural strings should use the same placeholders. Found {{ singular }} in the singular and {{ plural }} in the plural.',
			argumentCountMismatch:
				'sprintf format string expects {{ expected }} placeholder value argument(s), but {{ actual }} given',
		},
	},
	create( context ) {
		return {
			CallExpression( node ) {
				const { callee, arguments: args } = node;

				if ( getTranslateFunctionName( callee ) !== 'sprintf' ) {
					return;
				}

				if ( ! args.length ) {
					context.report( {
						node,
						messageId: 'noFormatString',
					} );
					return;
				}

				if ( args.length < 2 ) {
					if ( args[ 0 ].type === 'SpreadElement' ) {
						return;
					}

					context.report( {
						node,
						messageId: 'noPlaceholderArgs',
					} );
					return;
				}

				/** @type {unknown[]} */
				let candidates;
				switch ( args[ 0 ].type ) {
					case 'Literal':
						candidates = [ args[ 0 ].value ].filter( ( arg ) => {
							// Since a Literal may be a number, verify the
							// value is a string.
							return typeof arg === 'string';
						} );
						break;

					case 'CallExpression':
						const argFunctionName = getTranslateFunctionName(
							args[ 0 ].callee
						);

						// All possible options (arguments) from a translate
						// function must be valid.
						candidates = getTranslateFunctionArgs(
							argFunctionName,
							args[ 0 ].arguments,
							false
						).map( ( arg ) =>
							arg ? getTextContentFromNode( arg ) : false
						);

						// An unknown function call may produce a valid string
						// value. Ideally its result is verified, but this is
						// not straight-forward to implement. Thus, bail.
						if ( candidates.filter( Boolean ).length === 0 ) {
							return;
						}

						break;

					case 'Identifier':
						// Identifiers may refer to a valid string variable.
						// Ideally its reference value is verified, but this is
						// not straight-forward to implement. Thus, bail.
						return;

					default:
						candidates = [];
				}

				if ( ! candidates.length ) {
					context.report( {
						node,
						messageId: 'invalidFormatString',
					} );
					return;
				}

				// A translation function argument that is not a string, such
				// as a variable, may hold any format string. Thus, bail.
				if (
					candidates.some(
						( candidate ) => typeof candidate !== 'string'
					)
				) {
					return;
				}

				const placeholderLists = /** @type {string[]} */ (
					candidates
				).map( getSprintfPlaceholders );

				// Prioritize placeholder number consistency over matching
				// placeholder, since it's a more common error to omit a
				// placeholder from the singular form of pluralization.
				if (
					placeholderLists.some(
						( placeholders ) =>
							placeholders.length !== placeholderLists[ 0 ].length
					)
				) {
					context.report( {
						node,
						messageId: 'placeholderMismatch',
					} );
					return;
				}

				for ( const placeholders of placeholderLists ) {
					// Translators cannot reorder unordered placeholders, as in
					// `'%s of %s'`.
					if (
						placeholders.length > 1 &&
						placeholders.some( ( { isOrdered } ) => ! isOrdered )
					) {
						context.report( {
							node,
							messageId: 'noOrderedPlaceholders',
						} );
						return;
					}

					// Catch strings without placeholders, including strings
					// that only contain escaped percent signs (`%%`).
					if ( ! placeholders.length ) {
						context.report( {
							node,
							messageId: 'noPlaceholders',
						} );
						return;
					}
				}

				// The singular and plural strings of `_n()` and `_nx()` are
				// formatted with the same arguments, so they should read the
				// same arguments, with the same types, in any order.
				const [ firstKeys, ...otherKeys ] =
					placeholderLists.map( getPlaceholderKeys );
				const mismatchIndex = otherKeys.findIndex(
					( keys ) => keys.join() !== firstKeys.join()
				);

				if ( mismatchIndex !== -1 ) {
					const format = (
						/** @type {import('../utils/get-sprintf-placeholders').SprintfPlaceholder[]} */ placeholders
					) => placeholders.map( ( { raw } ) => raw ).join( ', ' );

					context.report( {
						node,
						messageId: 'pluralPlaceholderMismatch',
						data: {
							singular: format( placeholderLists[ 0 ] ),
							plural: format(
								placeholderLists[ mismatchIndex + 1 ]
							),
						},
					} );
					return;
				}

				const actual = getArgumentCount( args.slice( 1 ) );

				if ( actual === null ) {
					return;
				}

				const requiredCounts = placeholderLists.map(
					( placeholders ) =>
						getSprintfArgumentPositions( placeholders )
							.requiredArgumentCount
				);

				// Named placeholders read properties of a single object
				// argument, so the number of arguments says nothing.
				if ( requiredCounts.includes( null ) ) {
					return;
				}

				const expected = Math.max(
					.../** @type {number[]} */ ( requiredCounts )
				);

				if ( actual !== expected ) {
					context.report( {
						node,
						messageId: 'argumentCountMismatch',
						data: { expected, actual },
					} );
				}
			},
		};
	},
};
