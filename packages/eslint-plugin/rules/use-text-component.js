const fs = require( 'fs' );
const path = require( 'path' );

const TEXT_ELEMENTS = new Set( [ 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p' ] );

/**
 * CSS properties that the `variant` prop of `Text` sets.
 */
const TYPOGRAPHY_PROPERTIES = new Set( [
	'font',
	'font-family',
	'font-size',
	'font-weight',
	'line-height',
] );

/**
 * The same properties as they are written in a React `style` object.
 */
const TYPOGRAPHY_STYLE_KEYS = new Map( [
	[ 'font', 'font' ],
	[ 'fontFamily', 'font-family' ],
	[ 'fontSize', 'font-size' ],
	[ 'fontWeight', 'font-weight' ],
	[ 'lineHeight', 'line-height' ],
] );

/**
 * Values that reset a property instead of setting a typographic style.
 */
const RESET_VALUES = new Set( [
	'inherit',
	'initial',
	'unset',
	'revert',
	'revert-layer',
] );

/**
 * A value that only reads a private custom property, such as
 * `var(--_gcd-p-font-size, 13px)`. These bridge a style that is set elsewhere,
 * as in the global CSS defenses of `@wordpress/ui`.
 */
const PRIVATE_CUSTOM_PROPERTY_VALUE =
	/^var\(\s*--_[\w-]*\s*(?:,[^()]*(?:\([^()]*\)[^()]*)*)?\)$/;

/**
 * Typography mixins from `@wordpress/base-styles`, which the `Text` variants
 * are built from. Matches `heading-large`, `mixins.body-medium` and so on.
 */
const TYPOGRAPHY_MIXIN =
	/^(?:[\w-]+\.)?(heading|body)-(?:2x-|x-)?(?:small|medium|large)\b/;

/**
 * Packages whose own source the rule skips. `@wordpress/ui` builds `Text` and
 * the primitives below it, so its elements set typography on purpose.
 */
const IGNORED_PACKAGES = new Set( [ '@wordpress/ui' ] );

const STYLESHEET_EXTENSIONS = /\.(?:css|scss)$/i;
const MODULE_STYLESHEET_EXTENSIONS = /\.module\.(?:css|scss)$/i;

/**
 * Parsed stylesheets, keyed by absolute path. Each entry stores the file's
 * modification time so that a long-running ESLint process, such as an editor
 * integration, picks up changes.
 *
 * @type {Map<string, { mtimeMs: number, classes: Map<string, Set<string>> }>}
 */
const stylesheetCache = new Map();

/**
 * Name of the nearest `package.json`, keyed by directory.
 *
 * @type {Map<string, string | undefined>}
 */
const packageNameCache = new Map();

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
	meta: {
		type: 'suggestion',
		docs: {
			description:
				'Prefer the `Text` component from `@wordpress/ui` over heading and paragraph elements styled with custom typography.',
			url: 'https://github.com/WordPress/gutenberg/blob/HEAD/packages/eslint-plugin/docs/rules/use-text-component.md',
		},
		schema: [
			{
				type: 'object',
				properties: {
					stylesheets: {
						type: 'array',
						items: { type: 'string' },
						uniqueItems: true,
					},
				},
				additionalProperties: false,
			},
		],
		messages: {
			stylesheetTypography:
				'`<{{element}}>` gets {{properties}} from `.{{className}}` in `{{stylesheet}}`. Use `Text` from `@wordpress/ui` with a `variant` and `render={ <{{element}} /> }` instead.',
			inlineTypography:
				'`<{{element}}>` sets {{properties}} in its `style` prop. Use `Text` from `@wordpress/ui` with a `variant` and `render={ <{{element}} /> }` instead.',
		},
	},
	create( context ) {
		const filename = context.physicalFilename || context.filename;
		const directory = path.dirname( filename );
		const { stylesheets: extraStylesheets = [] } =
			context.options[ 0 ] || {};

		/**
		 * Local names of CSS module imports, mapped to the module's path.
		 *
		 * @type {Map<string, string>}
		 */
		const moduleImports = new Map();

		/**
		 * Stylesheets whose class names apply to string class names: global
		 * stylesheets imported from this file, and those the `stylesheets`
		 * option names.
		 *
		 * @type {string[]}
		 */
		const globalStylesheets = [];
		let hasResolvedOptionStylesheets = false;

		/**
		 * Adds the `stylesheets` option's paths on first use, so files
		 * without a heading or paragraph skip resolving them.
		 *
		 * @return {string[]} Stylesheets for string class names.
		 */
		function getGlobalStylesheets() {
			if ( ! hasResolvedOptionStylesheets ) {
				hasResolvedOptionStylesheets = true;
				for ( const name of extraStylesheets ) {
					globalStylesheets.push( path.resolve( directory, name ) );
				}
			}
			return globalStylesheets;
		}

		/** @type {import('estree-jsx').JSXOpeningElement[]} */
		const textElements = [];

		return {
			ImportDeclaration( node ) {
				const source = node.source.value;
				if (
					typeof source !== 'string' ||
					! source.startsWith( '.' )
				) {
					return;
				}

				const importPath = source.replace( /[?#].*$/, '' );
				if ( ! STYLESHEET_EXTENSIONS.test( importPath ) ) {
					return;
				}

				const absolutePath = path.resolve( directory, importPath );
				if ( ! MODULE_STYLESHEET_EXTENSIONS.test( importPath ) ) {
					globalStylesheets.push( absolutePath );
					return;
				}

				for ( const specifier of node.specifiers ) {
					if (
						specifier.type === 'ImportDefaultSpecifier' ||
						specifier.type === 'ImportNamespaceSpecifier'
					) {
						moduleImports.set( specifier.local.name, absolutePath );
					}
				}
			},
			JSXOpeningElement( node ) {
				if (
					node.name.type === 'JSXIdentifier' &&
					TEXT_ELEMENTS.has( node.name.name ) &&
					! isRenderPropValue( node.parent )
				) {
					textElements.push( node );
				}
			},
			// Report once the whole file is read, so that imports below the
			// component still count.
			'Program:exit'() {
				if (
					textElements.length === 0 ||
					IGNORED_PACKAGES.has( getPackageName( directory ) )
				) {
					return;
				}
				for ( const node of textElements ) {
					checkElement( node );
				}
			},
		};

		/**
		 * @param {import('estree-jsx').JSXOpeningElement} node
		 */
		function checkElement( node ) {
			const element = node.name.name;

			for ( const attribute of node.attributes ) {
				if (
					attribute.type !== 'JSXAttribute' ||
					attribute.name.type !== 'JSXIdentifier' ||
					attribute.value?.type !== 'JSXExpressionContainer'
				) {
					continue;
				}

				if ( attribute.name.name === 'style' ) {
					const properties = getInlineTypography(
						attribute.value.expression
					);
					if ( properties.length ) {
						context.report( {
							node: attribute,
							messageId: 'inlineTypography',
							data: {
								element,
								properties: formatList( properties ),
							},
						} );
					}
				}
			}

			const classNameAttribute = node.attributes.find(
				( attribute ) =>
					attribute.type === 'JSXAttribute' &&
					attribute.name.type === 'JSXIdentifier' &&
					attribute.name.name === 'className'
			);
			if ( ! classNameAttribute?.value ) {
				return;
			}

			const references = [];
			collectClassReferences(
				classNameAttribute.value.type === 'JSXExpressionContainer'
					? classNameAttribute.value.expression
					: classNameAttribute.value,
				references
			);

			for ( const { className, stylesheet } of references ) {
				const candidates = stylesheet
					? [ stylesheet ]
					: getGlobalStylesheets();

				for ( const candidate of candidates ) {
					const properties =
						getStylesheetClasses( candidate )?.get( className );
					if ( ! properties?.size ) {
						continue;
					}

					context.report( {
						node: classNameAttribute,
						messageId: 'stylesheetTypography',
						data: {
							element,
							className,
							properties: formatList( [ ...properties ] ),
							stylesheet: path.relative( directory, candidate ),
						},
					} );
					// One report per element is enough to act on.
					return;
				}
			}
		}

		/**
		 * Collects the class names an expression can produce, following
		 * string literals, CSS module property reads and calls to helpers
		 * such as `clsx`.
		 *
		 * @param {import('estree').Node | null | undefined}          node
		 * @param {Array<{ className: string, stylesheet?: string }>} references
		 */
		function collectClassReferences( node, references ) {
			if ( ! node ) {
				return;
			}

			switch ( node.type ) {
				case 'Literal':
					if ( typeof node.value === 'string' ) {
						for ( const className of splitClassNames(
							node.value
						) ) {
							references.push( { className } );
						}
					}
					break;
				case 'TemplateLiteral':
					for ( const quasi of node.quasis ) {
						for ( const className of splitClassNames(
							quasi.value.cooked ?? ''
						) ) {
							references.push( { className } );
						}
					}
					for ( const expression of node.expressions ) {
						collectClassReferences( expression, references );
					}
					break;
				case 'MemberExpression': {
					if (
						node.object.type !== 'Identifier' ||
						! moduleImports.has( node.object.name )
					) {
						break;
					}
					const className = getPropertyName( node );
					if ( className ) {
						references.push( {
							className,
							stylesheet: moduleImports.get( node.object.name ),
						} );
					}
					break;
				}
				case 'CallExpression':
					for ( const argument of node.arguments ) {
						collectClassReferences( argument, references );
					}
					break;
				case 'ArrayExpression':
					for ( const element of node.elements ) {
						collectClassReferences( element, references );
					}
					break;
				case 'ObjectExpression':
					for ( const property of node.properties ) {
						if ( property.type !== 'Property' ) {
							continue;
						}
						if ( property.computed ) {
							collectClassReferences( property.key, references );
						} else if ( property.key.type === 'Identifier' ) {
							references.push( {
								className: property.key.name,
							} );
						} else {
							collectClassReferences( property.key, references );
						}
					}
					break;
				case 'ConditionalExpression':
					collectClassReferences( node.consequent, references );
					collectClassReferences( node.alternate, references );
					break;
				case 'LogicalExpression':
					// In `isActive && 'class'`, the left side is a condition.
					if ( node.operator !== '&&' ) {
						collectClassReferences( node.left, references );
					}
					collectClassReferences( node.right, references );
					break;
				case 'BinaryExpression':
					collectClassReferences( node.left, references );
					collectClassReferences( node.right, references );
					break;
			}
		}
	},
};

/**
 * @param {string} directory Absolute path of a directory.
 * @return {string | undefined} The `name` in the nearest `package.json`.
 */
function getPackageName( directory ) {
	if ( packageNameCache.has( directory ) ) {
		return packageNameCache.get( directory );
	}

	let name;
	const manifest = path.join( directory, 'package.json' );
	if ( fs.existsSync( manifest ) ) {
		try {
			name = JSON.parse( fs.readFileSync( manifest, 'utf8' ) ).name;
		} catch {
			name = undefined;
		}
	} else if ( path.dirname( directory ) !== directory ) {
		name = getPackageName( path.dirname( directory ) );
	}

	packageNameCache.set( directory, name );
	return name;
}

/**
 * Whether a JSX element is the value of a `render` prop, as in
 * `<Text render={ <h2 /> } />`, where `Text` already sets the typography.
 *
 * @param {import('estree-jsx').JSXElement} element
 * @return {boolean} Whether the element is passed to a `render` prop.
 */
function isRenderPropValue( element ) {
	const container = element.parent;
	return (
		container?.type === 'JSXExpressionContainer' &&
		container.parent?.type === 'JSXAttribute' &&
		container.parent.name.name === 'render'
	);
}

/**
 * @param {import('estree').MemberExpression} node
 * @return {string | undefined} The static property name, if there is one.
 */
function getPropertyName( node ) {
	if ( ! node.computed && node.property.type === 'Identifier' ) {
		return node.property.name;
	}
	if (
		node.property.type === 'Literal' &&
		typeof node.property.value === 'string'
	) {
		return node.property.value;
	}
	if (
		node.property.type === 'TemplateLiteral' &&
		node.property.expressions.length === 0
	) {
		return node.property.quasis[ 0 ].value.cooked ?? undefined;
	}
	return undefined;
}

/**
 * @param {import('estree').Node} node The `style` prop's expression.
 * @return {string[]} The typography properties set in an inline style object.
 */
function getInlineTypography( node ) {
	if ( node.type !== 'ObjectExpression' ) {
		return [];
	}

	const properties = [];
	for ( const property of node.properties ) {
		if ( property.type !== 'Property' || property.computed ) {
			continue;
		}
		const key =
			property.key.type === 'Identifier'
				? property.key.name
				: property.key.value;
		const cssProperty = TYPOGRAPHY_STYLE_KEYS.get( key );
		if (
			cssProperty &&
			! (
				property.value.type === 'Literal' &&
				RESET_VALUES.has( String( property.value.value ) )
			)
		) {
			properties.push( cssProperty );
		}
	}
	return properties;
}

/**
 * @param {string} value A `className` string.
 * @return {string[]} The class names in the string.
 */
function splitClassNames( value ) {
	return value.split( /\s+/ ).filter( Boolean );
}

/**
 * @param {string[]} properties
 * @return {string} The properties, formatted for a message.
 */
function formatList( properties ) {
	return properties.map( ( property ) => `\`${ property }\`` ).join( ', ' );
}

/**
 * Reads a stylesheet and finds the typography each class sets on the element
 * it is applied to.
 *
 * @param {string} file Absolute path of the stylesheet.
 * @return {Map<string, Set<string>> | undefined} Typography properties by
 * class name, or `undefined` if the file cannot be read or parsed.
 */
function getStylesheetClasses( file ) {
	const stat = fs.statSync( file, { throwIfNoEntry: false } );
	if ( ! stat ) {
		return undefined;
	}

	const cached = stylesheetCache.get( file );
	if ( cached && cached.mtimeMs === stat.mtimeMs ) {
		return cached.classes;
	}

	let classes;
	try {
		classes = parseStylesheet( fs.readFileSync( file, 'utf8' ) );
	} catch {
		classes = undefined;
	}
	stylesheetCache.set( file, { mtimeMs: stat.mtimeMs, classes } );
	return classes;
}

/**
 * @param {string} source Stylesheet source, in CSS or SCSS syntax.
 * @return {Map<string, Set<string>>} Typography properties by class name.
 */
function parseStylesheet( source ) {
	// Loaded on first use, so projects that do not enable the rule skip it.
	const root = require( 'postcss-scss' ).parse( source );
	/** @type {Map<string, Set<string>>} */
	const classes = new Map();

	/**
	 * @param {import('postcss').ChildNode} node
	 * @param {string}                      typography
	 */
	function record( node, typography ) {
		const rule = getClosestRule( node );
		if ( ! rule ) {
			return;
		}
		for ( const selector of resolveSelectors( rule ) ) {
			for ( const className of getSubjectClassNames( selector ) ) {
				if ( ! classes.has( className ) ) {
					classes.set( className, new Set() );
				}
				classes.get( className ).add( typography );
			}
		}
	}

	root.walkDecls( ( declaration ) => {
		const property = declaration.prop.toLowerCase();
		if (
			TYPOGRAPHY_PROPERTIES.has( property ) &&
			! isUnstyledValue( declaration.value )
		) {
			record( declaration, property );
		}
	} );

	root.walkAtRules( 'include', ( atRule ) => {
		const match = atRule.params.trim().match( TYPOGRAPHY_MIXIN );
		if ( match ) {
			record( atRule, `@include ${ atRule.params.trim() }` );
		}
	} );

	return classes;
}

/**
 * @param {string} value A declaration value.
 * @return {boolean} Whether the value resets the property or only reads a
 * private custom property, instead of setting a typographic style.
 */
function isUnstyledValue( value ) {
	const normalized = value.trim().toLowerCase();
	return (
		RESET_VALUES.has( normalized ) ||
		PRIVATE_CUSTOM_PROPERTY_VALUE.test( normalized )
	);
}

/**
 * @param {import('postcss').ChildNode} node
 * @return {import('postcss').Rule | undefined} The rule the node applies to,
 * looking through at-rules such as `@media`.
 */
function getClosestRule( node ) {
	let parent = node.parent;
	while ( parent && parent.type !== 'root' ) {
		if ( parent.type === 'rule' ) {
			return parent;
		}
		parent = parent.parent;
	}
	return undefined;
}

/**
 * Resolves a rule's selectors against its ancestors, as Sass nesting does.
 *
 * @param {import('postcss').Rule} rule
 * @return {string[]} The full selectors the rule matches.
 */
function resolveSelectors( rule ) {
	const own = splitTopLevel( rule.selector, ',' )
		.map( ( selector ) => selector.trim() )
		.filter( Boolean );

	const parentRule = getClosestRule( rule );
	if ( ! parentRule || isInsideAtRoot( rule, parentRule ) ) {
		return own;
	}

	const parents = resolveSelectors( parentRule );
	const resolved = [];
	for ( const parentSelector of parents ) {
		for ( const selector of own ) {
			resolved.push(
				selector.includes( '&' )
					? selector.replace( /&/g, parentSelector )
					: `${ parentSelector } ${ selector }`
			);
		}
	}
	return resolved;
}

/**
 * @param {import('postcss').Rule} rule
 * @param {import('postcss').Rule} parentRule
 * @return {boolean} Whether an `@at-root` sits between the rule and its parent.
 */
function isInsideAtRoot( rule, parentRule ) {
	for (
		let node = rule.parent;
		node && node !== parentRule;
		node = node.parent
	) {
		if ( node.type === 'atrule' && node.name === 'at-root' ) {
			return true;
		}
	}
	return false;
}

/**
 * Finds the class names on the element a selector styles: the last compound
 * selector, outside functional pseudo-classes such as `:not()`. Selectors
 * that target a pseudo-element, or contain Sass interpolation, style no class.
 *
 * @param {string} selector A full selector.
 * @return {string[]} Class names on the selector's subject.
 */
function getSubjectClassNames( selector ) {
	if ( selector.includes( '#{' ) ) {
		return [];
	}

	const compounds = splitTopLevel( selector, /[\s>+~]/ ).filter( Boolean );
	const subject = compounds[ compounds.length - 1 ];
	if ( ! subject || subject.includes( '::' ) ) {
		return [];
	}

	const withoutArguments = removeParenthesized( subject );
	if (
		/:(?:before|after|first-line|first-letter)\b/.test( withoutArguments )
	) {
		return [];
	}

	return [ ...withoutArguments.matchAll( /\.(-?[_a-zA-Z][\w-]*)/g ) ].map(
		( match ) => match[ 1 ]
	);
}

/**
 * Splits a string on a separator, ignoring separators inside parentheses,
 * brackets and quotes.
 *
 * @param {string}          value
 * @param {string | RegExp} separator A character, or a pattern matching one.
 * @return {string[]} The parts.
 */
function splitTopLevel( value, separator ) {
	const isSeparator =
		typeof separator === 'string'
			? ( character ) => character === separator
			: ( character ) => separator.test( character );

	const parts = [];
	let depth = 0;
	let quote = null;
	let current = '';

	for ( const character of value ) {
		if ( quote ) {
			if ( character === quote ) {
				quote = null;
			}
		} else if ( character === '"' || character === "'" ) {
			quote = character;
		} else if ( character === '(' || character === '[' ) {
			depth++;
		} else if ( character === ')' || character === ']' ) {
			depth--;
		} else if ( depth === 0 && isSeparator( character ) ) {
			parts.push( current );
			current = '';
			continue;
		}
		current += character;
	}
	parts.push( current );
	return parts;
}

/**
 * @param {string} value
 * @return {string} The value with parenthesized and bracketed parts removed.
 */
function removeParenthesized( value ) {
	let depth = 0;
	let result = '';
	for ( const character of value ) {
		if ( character === '(' || character === '[' ) {
			depth++;
		} else if ( character === ')' || character === ']' ) {
			depth--;
		} else if ( depth === 0 ) {
			result += character;
		}
	}
	return result;
}
