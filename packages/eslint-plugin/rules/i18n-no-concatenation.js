const { TRANSLATION_FUNCTIONS } = require( '../utils/constants' );
const {
	getTextContentFromNode,
} = require( '../utils/get-text-content-from-node' );
const {
	getTranslateFunctionName,
} = require( '../utils/get-translate-function-name' );

/** @typedef {import('estree').Node} Node */

/*
 * ESTree does not define JSX nodes. These types describe the parts of them
 * that this rule reads.
 */

/** @typedef {{ type: 'JSXIdentifier', name: string }} JSXIdentifier */
/** @typedef {{ type: 'JSXMemberExpression' | 'JSXNamespacedName' }} JSXOtherName */
/** @typedef {{ type: 'JSXAttribute', name: JSXIdentifier | JSXOtherName }} JSXAttribute */
/** @typedef {{ type: 'JSXSpreadAttribute' }} JSXSpreadAttribute */
/** @typedef {{ type: 'JSXText', value: string }} JSXText */
/** @typedef {{ type: 'JSXEmptyExpression' }} JSXEmptyExpression */
/** @typedef {{ type: 'JSXExpressionContainer', expression: Node | JSXEmptyExpression }} JSXExpressionContainer */
/** @typedef {{ name: JSXIdentifier | JSXOtherName, attributes: Array<JSXAttribute | JSXSpreadAttribute> }} JSXOpeningElement */
/** @typedef {{ type: 'JSXElement', openingElement: JSXOpeningElement, children: JSXChild[] }} JSXElement */
/** @typedef {{ type: 'JSXFragment', children: JSXChild[] }} JSXFragment */
/** @typedef {{ type: 'JSXSpreadChild' }} JSXSpreadChild */
/** @typedef {JSXText | JSXExpressionContainer | JSXElement | JSXFragment | JSXSpreadChild} JSXChild */

/** @typedef {Node | JSXChild | JSXEmptyExpression} AnyNode */

/**
 * Matches punctuation that ends a sentence, so that the text after it can be
 * translated separately: a sentence terminal in any script, such as `.`, `?`,
 * `。` or `؟`, or an ellipsis, optionally followed by closing quotes or
 * brackets, as in `"Done."`.
 *
 * @type {RegExp}
 */
const REGEXP_SENTENCE_END =
	/[\p{Sentence_Terminal}…][\p{Close_Punctuation}\p{Final_Punctuation}"']*$/u;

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
 * @param {AnyNode} node Node.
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
 * @param {AnyNode} node Node.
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
 * @param {AnyNode} node Translated node.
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

	if ( node.type !== 'CallExpression' ) {
		return null;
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
 * @param {AnyNode} node Node.
 *
 * @return {AnyNode[]} Operands, from left to right.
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
 * @param {JSXElement} node JSXElement node.
 *
 * @return {?string} Element name, or `null` for a member or namespaced name.
 */
function getJsxElementName( node ) {
	const { name } = node.openingElement;
	return name.type === 'JSXIdentifier' ? name.name : null;
}

/**
 * Returns whether a JSX element renders inline with the text around it: an
 * inline HTML element, an element with an `href` attribute, which renders a
 * link whatever its component, such as `ExternalLink` or `Link`, or a
 * component named in the `inlineComponents` option.
 *
 * @param {JSXElement}  node             JSXElement node.
 * @param {Set<string>} inlineComponents Names of inline elements.
 *
 * @return {boolean} Whether the element is inline.
 */
function isInlineElement( node, inlineComponents ) {
	const name = getJsxElementName( node );
	return (
		( name !== null && inlineComponents.has( name ) ) ||
		node.openingElement.attributes.some(
			( attribute ) =>
				attribute.type === 'JSXAttribute' &&
				attribute.name.type === 'JSXIdentifier' &&
				attribute.name.name === 'href'
		)
	);
}

/**
 * Returns whether an expression evaluates to text or a number, and so cannot
 * be an element: a literal, a template literal, or arithmetic. Variables and
 * calls are not counted, since without type information they may hold an
 * element, such as an icon, as well as text.
 *
 * @param {AnyNode} node Expression node.
 *
 * @return {boolean} Whether the expression is a text value.
 */
function isTextValue( node ) {
	switch ( node.type ) {
		case 'Literal':
			return (
				( typeof node.value === 'string' && !! node.value.trim() ) ||
				typeof node.value === 'number'
			);
		case 'TemplateLiteral':
			return true;
		case 'BinaryExpression':
			return [ '+', '-', '*', '/', '%', '**' ].includes( node.operator );
		case 'UnaryExpression':
			return node.operator === '-' || node.operator === '+';
		default:
			return false;
	}
}

/**
 * Returns whether a JSX child holds text with a letter or digit, a translated
 * string, or an inline element containing either.
 *
 * @param {AnyNode}     node             JSX child node.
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
			isInlineElement( node, inlineComponents ) &&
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
 * contribute to the text: translated expressions, text, text values such as
 * `{ ':' }` or `{ count + 1 }`, and inline elements containing words. Elements
 * that are not inline, such as `<br />` or `<p>`, end a run. Variables and
 * calls, which may be elements, such as `{ icon }`, are left out.
 *
 * @param {AnyNode[]}   children         JSX child nodes.
 * @param {Set<string>} inlineComponents Names of inline elements.
 *
 * @return {AnyNode[][]} Runs of text children.
 */
function getInlineRuns( children, inlineComponents ) {
	/** @type {AnyNode[][]} */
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

			if (
				isTranslated( expression ) ||
				( isTextValue( expression ) &&
					! isStringWithoutText( expression ) )
			) {
				run.push( child );
			}
		} else if ( child.type === 'JSXElement' ) {
			if ( ! isInlineElement( child, inlineComponents ) ) {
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
 * @param {AnyNode} node JSX child node.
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
 * @param {AnyNode} node JSX child node.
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
 * @param {AnyNode} previous Previous JSX child.
 * @param {AnyNode} current  JSX child.
 *
 * @return {boolean} Whether the pieces are combined.
 */
function isCombined( previous, current ) {
	return (
		! endsSentence( previous ) &&
		! ( isConditional( previous ) && isConditional( current ) )
	);
}

/**
 * Splits a run into groups of pieces that read as one sentence, starting a
 * new group after a translated string that ends a sentence, and between two
 * alternatives rendered under a condition.
 *
 * @param {AnyNode[]} run Run of text children.
 *
 * @return {AnyNode[][]} Groups of combined pieces.
 */
function getSentenceGroups( run ) {
	/** @type {AnyNode[][]} */
	const groups = [];

	run.forEach( ( child, index ) => {
		if ( index === 0 || ! isCombined( run[ index - 1 ], child ) ) {
			groups.push( [] );
		}
		groups[ groups.length - 1 ].push( child );
	} );

	return groups;
}

/** @type {import('eslint').Rule.RuleModule} */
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
			...( context.options[ 0 ]?.inlineComponents ?? [] ),
		] );

		/**
		 * Reports translated strings combined with other text among the
		 * children of a JSX element or fragment.
		 *
		 * @param {JSXElement | JSXFragment} node JSXElement or JSXFragment node.
		 */
		function checkJsxChildren( node ) {
			for ( const run of getInlineRuns(
				node.children,
				inlineComponents
			) ) {
				for ( const group of getSentenceGroups( run ) ) {
					// Report a translated string in the group itself, not one
					// in another group of the same run.
					const translated = group.find(
						( child ) =>
							child.type === 'JSXExpressionContainer' &&
							isTranslated( child.expression )
					);

					if ( group.length > 1 && translated ) {
						context.report( {
							node: translated,
							messageId: 'concatenated',
						} );
					}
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

				const hasText = node.quasis.some( ( quasi ) => {
					const text = quasi.value.cooked ?? '';
					return (
						! hasNoText( text ) &&
						! REGEXP_FILE_EXTENSION.test( text )
					);
				} );

				if ( hasText || node.expressions.length > 1 ) {
					context.report( {
						node,
						messageId: 'concatenated',
					} );
				}
			},
			// ESLint's listener types only cover ESTree nodes, not JSX.
			JSXElement: ( /** @type {unknown} */ node ) =>
				checkJsxChildren( /** @type {JSXElement} */ ( node ) ),
			JSXFragment: ( /** @type {unknown} */ node ) =>
				checkJsxChildren( /** @type {JSXFragment} */ ( node ) ),
		};
	},
};
