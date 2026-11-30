const {
	TRANSLATION_FUNCTIONS,
	getTextContentFromNode,
	getTranslateFunctionName,
} = require( '../utils' );

/**
 * Matches punctuation that ends a sentence, so that the text after it can be
 * translated separately.
 *
 * @type {RegExp}
 */
const REGEXP_SENTENCE_END = /[.!?…。！？]$/;

/**
 * Functions that return a translated string, or an element made from one,
 * when their first argument is a translated string.
 *
 * @type {Set<string>}
 */
const TRANSLATED_WRAPPER_FUNCTIONS = new Set( [
	'sprintf',
	'createInterpolateElement',
] );

/**
 * Elements that flow inline with the text around them, so that text inside
 * them and text next to them read as one sentence.
 *
 * @type {Set<string>}
 */
const INLINE_ELEMENTS = new Set( [
	'a',
	'abbr',
	'b',
	'bdi',
	'bdo',
	'cite',
	'code',
	'data',
	'del',
	'dfn',
	'em',
	'i',
	'ins',
	'kbd',
	'mark',
	'q',
	's',
	'samp',
	'small',
	'span',
	'strong',
	'sub',
	'sup',
	'time',
	'u',
	'var',
] );

/**
 * Components that render inline elements by default, such as links. More can
 * be added with the `inlineComponents` option.
 *
 * @type {string[]}
 */
const DEFAULT_INLINE_COMPONENTS = [ 'ExternalLink' ];

/**
 * Matches a string that is a file extension, such as `.zip`, which is joined
 * to a translated file name without forming a sentence.
 *
 * @type {RegExp}
 */
const REGEXP_FILE_EXTENSION = /^\.[a-z0-9]{1,5}$/i;

/**
 * Matches text with a letter or digit, as opposed to punctuation or symbols
 * only, such as the `*` marking a required field.
 *
 * @type {RegExp}
 */
const REGEXP_WORD_CHARACTER = /[\p{L}\p{N}]/u;

/**
 * Returns whether a node evaluates to a translated string.
 *
 * @param {Object} node Node.
 *
 * @return {boolean} Whether the node is translated.
 */
function isTranslated( node ) {
	if ( ! node ) {
		return false;
	}

	// `condition ? __( 'A' ) : __( 'B' )` and `condition && __( 'A' )`.
	if ( node.type === 'ConditionalExpression' ) {
		return (
			isTranslated( node.consequent ) && isTranslated( node.alternate )
		);
	}

	if ( node.type === 'LogicalExpression' ) {
		return isTranslated( node.right );
	}

	if ( node.type !== 'CallExpression' ) {
		return false;
	}

	const functionName = getTranslateFunctionName( node.callee );

	if ( TRANSLATION_FUNCTIONS.has( functionName ) ) {
		return true;
	}

	return (
		TRANSLATED_WRAPPER_FUNCTIONS.has( functionName ) &&
		isTranslated( node.arguments[ 0 ] )
	);
}

/**
 * Returns whether a string contains no text other than whitespace and HTML
 * tags, as in `'<strong>'` or `' '`.
 *
 * @param {string} string String.
 *
 * @return {boolean} Whether the string has no text.
 */
function hasNoText( string ) {
	return ! string.replace( /<[^>]*>/g, '' ).trim();
}

/**
 * Returns whether a node is a string literal made only of whitespace and HTML
 * tags.
 *
 * @param {Object} node Node.
 *
 * @return {boolean} Whether the node is a string without text.
 */
function isStringWithoutText( node ) {
	if ( node.type === 'Literal' ) {
		return (
			typeof node.value === 'string' &&
			( hasNoText( node.value ) ||
				REGEXP_FILE_EXTENSION.test( node.value ) )
		);
	}

	if ( node.type === 'TemplateLiteral' ) {
		return (
			node.expressions.length === 0 &&
			hasNoText( node.quasis[ 0 ].value.cooked ?? '' )
		);
	}

	return false;
}

/**
 * Returns the text that a translated node ends with, as far as it is known.
 *
 * @param {Object} node Translated node.
 *
 * @return {?string} The singular, or for plurals the plural, string.
 */
function getTranslatedText( node ) {
	if ( node.type === 'ConditionalExpression' ) {
		const consequent = getTranslatedText( node.consequent );
		const alternate = getTranslatedText( node.alternate );
		// Only treat the text as known when both branches end the same way.
		return consequent !== null &&
			alternate !== null &&
			REGEXP_SENTENCE_END.test( consequent.trim() ) ===
				REGEXP_SENTENCE_END.test( alternate.trim() )
			? alternate
			: null;
	}

	if ( node.type === 'LogicalExpression' ) {
		return getTranslatedText( node.right );
	}

	const functionName = getTranslateFunctionName( node.callee );

	if ( TRANSLATED_WRAPPER_FUNCTIONS.has( functionName ) ) {
		return getTranslatedText( node.arguments[ 0 ] );
	}

	const textNode =
		functionName === '_n' || functionName === '_nx'
			? node.arguments[ 1 ]
			: node.arguments[ 0 ];
	const text = textNode && getTextContentFromNode( textNode );

	return typeof text === 'string' ? text : null;
}

/**
 * Returns the operands of a chain of `+` operations.
 *
 * @param {Object} node Node.
 *
 * @return {Object[]} Operands, from left to right.
 */
function getConcatenatedOperands( node ) {
	if ( node.type === 'BinaryExpression' && node.operator === '+' ) {
		return [
			...getConcatenatedOperands( node.left ),
			...getConcatenatedOperands( node.right ),
		];
	}

	return [ node ];
}

/**
 * Returns the name of a JSX element, such as `a` or `ExternalLink`.
 *
 * @param {Object} node JSXElement node.
 *
 * @return {?string} Element name, or `null` for a member or namespaced name.
 */
function getJsxElementName( node ) {
	const { name } = node.openingElement;
	return name.type === 'JSXIdentifier' ? name.name : null;
}

/**
 * Returns whether an expression may evaluate to an element, such as an icon,
 * rather than to text.
 *
 * @param {Object} node Expression node.
 *
 * @return {boolean} Whether the expression may be an element.
 */
function mayBeElement( node ) {
	switch ( node.type ) {
		case 'JSXElement':
		case 'JSXFragment':
			return true;
		case 'ConditionalExpression':
			return (
				mayBeElement( node.consequent ) ||
				mayBeElement( node.alternate )
			);
		case 'LogicalExpression':
			return mayBeElement( node.left ) || mayBeElement( node.right );
		case 'Identifier':
		case 'MemberExpression':
		case 'CallExpression':
		case 'ChainExpression':
		case 'TSNonNullExpression':
		case 'TSAsExpression':
			// Without type information, a variable or call may hold either. A
			// name like `icon`, `children` or `BlockIcon` usually holds
			// elements.
			const name = getExpressionName( node );
			return (
				name === null ||
				/^[A-Z]/.test( name ) ||
				REGEXP_ELEMENT_NAME.test( name )
			);
		default:
			return false;
	}
}

/**
 * Matches names that usually hold elements rather than text, such as `icon`,
 * `children`, `toolbarIcon` or `renderToolbar()`.
 *
 * @type {RegExp}
 */
const REGEXP_ELEMENT_NAME =
	/(?:^children$|^render|icon$|element$|elements$|component$|components$|button$|buttons$|link$|links$|badge$|spinner$|image$|preview$|content$|actions?$|control$|controls$)/i;

/**
 * Returns the name an expression refers to, such as `count` for `count`,
 * `item.count` or `getCount()`.
 *
 * @param {Object} node Expression node.
 *
 * @return {?string} Name.
 */
function getExpressionName( node ) {
	switch ( node.type ) {
		case 'Identifier':
			return node.name;
		case 'MemberExpression':
			return node.computed ? null : getExpressionName( node.property );
		case 'CallExpression':
			return getExpressionName( node.callee );
		case 'ChainExpression':
			return getExpressionName( node.expression );
		case 'TSNonNullExpression':
		case 'TSAsExpression':
			return getExpressionName( node.expression );
		default:
			return null;
	}
}

/**
 * Returns whether a JSX child holds text with a letter or digit, a translated
 * string, or an inline element containing either.
 *
 * @param {Object}      node             JSX child node.
 * @param {Set<string>} inlineComponents Names of inline elements.
 *
 * @return {boolean} Whether the node contains words.
 */
function containsWords( node, inlineComponents ) {
	if ( node.type === 'JSXText' ) {
		return REGEXP_WORD_CHARACTER.test( node.value );
	}

	if ( node.type === 'JSXExpressionContainer' ) {
		return isTranslated( node.expression );
	}

	if ( node.type === 'JSXElement' ) {
		return (
			inlineComponents.has( getJsxElementName( node ) ) &&
			node.children.some( ( child ) =>
				containsWords( child, inlineComponents )
			)
		);
	}

	return false;
}

/**
 * Splits the children of a JSX element or fragment into runs of inline
 * content, each read as one piece of text. A run keeps the children that
 * contribute to the text: translated expressions, text, values such as
 * `{ count }`, and inline elements containing words. Elements that are not
 * inline, such as `<br />` or `<p>`, end a run. Expressions that may be
 * elements, such as `{ icon }`, are left out.
 *
 * @param {Object[]}    children         JSX child nodes.
 * @param {Set<string>} inlineComponents Names of inline elements.
 *
 * @return {Object[][]} Runs of text children.
 */
function getInlineRuns( children, inlineComponents ) {
	const runs = [ [] ];

	for ( const child of children ) {
		const run = runs[ runs.length - 1 ];

		if ( child.type === 'JSXText' ) {
			if ( child.value.trim() ) {
				run.push( child );
			}
		} else if ( child.type === 'JSXExpressionContainer' ) {
			const { expression } = child;

			if ( expression.type === 'JSXEmptyExpression' ) {
				continue;
			}

			if ( isTranslated( expression ) ) {
				run.push( child );
			} else if ( isStringWithoutText( expression ) ) {
				continue;
			} else if ( ! mayBeElement( expression ) ) {
				run.push( child );
			}
		} else if ( child.type === 'JSXElement' ) {
			if ( ! inlineComponents.has( getJsxElementName( child ) ) ) {
				runs.push( [] );
			} else if ( containsWords( child, inlineComponents ) ) {
				run.push( child );
			}
		}
	}

	return runs;
}

/**
 * Returns whether a JSX child is a translated expression ending a sentence,
 * so that the text after it can be translated separately.
 *
 * @param {Object} node JSX child node.
 *
 * @return {boolean} Whether the node ends a sentence.
 */
function endsSentence( node ) {
	if (
		node.type !== 'JSXExpressionContainer' ||
		! isTranslated( node.expression )
	) {
		return false;
	}

	const text = getTranslatedText( node.expression );
	return text !== null && REGEXP_SENTENCE_END.test( text.trim() );
}

/**
 * Returns whether a JSX child is rendered only under a condition, as in
 * `{ isEmpty && __( 'Empty' ) }`. Two such children next to each other are
 * usually alternatives, not pieces of one sentence.
 *
 * @param {Object} node JSX child node.
 *
 * @return {boolean} Whether the node is conditional.
 */
function isConditional( node ) {
	return (
		node.type === 'JSXExpressionContainer' &&
		node.expression.type === 'LogicalExpression' &&
		node.expression.operator === '&&'
	);
}

/**
 * Returns whether two neighboring pieces of a run read as one sentence.
 *
 * @param {Object} previous Previous JSX child.
 * @param {Object} current  JSX child.
 *
 * @return {boolean} Whether the pieces are combined.
 */
function isCombined( previous, current ) {
	return (
		! endsSentence( previous ) &&
		! ( isConditional( previous ) && isConditional( current ) )
	);
}

module.exports = {
	meta: {
		type: 'suggestion',
		schema: [
			{
				type: 'object',
				properties: {
					inlineComponents: {
						type: 'array',
						items: { type: 'string' },
						uniqueItems: true,
					},
				},
				additionalProperties: false,
			},
		],
		messages: {
			concatenated:
				'Translatable strings should not be combined with other text. Use a single translatable string with placeholders, and sprintf() or createInterpolateElement(), instead.',
		},
	},
	create( context ) {
		const inlineComponents = new Set( [
			...INLINE_ELEMENTS,
			...DEFAULT_INLINE_COMPONENTS,
			...( context.options[ 0 ]?.inlineComponents ?? [] ),
		] );

		function checkJsxChildren( node ) {
			for ( const run of getInlineRuns(
				node.children,
				inlineComponents
			) ) {
				const translated = run.find(
					( child ) =>
						child.type === 'JSXExpressionContainer' &&
						isTranslated( child.expression )
				);

				if ( ! translated ) {
					continue;
				}

				if (
					run.some(
						( child, index ) =>
							index > 0 && isCombined( run[ index - 1 ], child )
					)
				) {
					context.report( {
						node: translated,
						messageId: 'concatenated',
					} );
				}
			}
		}

		return {
			BinaryExpression( node ) {
				if (
					node.operator !== '+' ||
					( node.parent.type === 'BinaryExpression' &&
						node.parent.operator === '+' )
				) {
					return;
				}

				const operands = getConcatenatedOperands( node );

				if (
					operands.some( isTranslated ) &&
					operands.filter(
						( operand ) => ! isStringWithoutText( operand )
					).length > 1
				) {
					context.report( {
						node,
						messageId: 'concatenated',
					} );
				}
			},
			TemplateLiteral( node ) {
				if (
					node.parent.type === 'TaggedTemplateExpression' ||
					! node.expressions.some( isTranslated )
				) {
					return;
				}

				const hasText = node.quasis.some(
					( quasi ) => ! hasNoText( quasi.value.cooked ?? '' )
				);

				if ( hasText || node.expressions.length > 1 ) {
					context.report( {
						node,
						messageId: 'concatenated',
					} );
				}
			},
			JSXElement: checkJsxChildren,
			JSXFragment: checkJsxChildren,
		};
	},
};
