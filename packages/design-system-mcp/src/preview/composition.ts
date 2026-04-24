/**
 * Composition input format.
 *
 * To keep the tool surface safe (no code execution, no imports, no JSX
 * parsing), `preview_composition` accepts a JSON-compatible tuple structure:
 *
 *   Element = string | number | boolean | null
 *           | [ name: string, props?: object | null, ...children: Element[] ]
 *
 * This mirrors the shape React itself uses internally and is straightforward
 * for LLMs to emit. The interpreter embedded in the preview HTML walks the
 * structure at render time and dispatches against the components exposed on
 * `window.DS` by the shell bundle.
 */

export type PrimitiveChild = string | number | boolean | null;

export type ElementTuple = [
	name: string,
	props?: Record< string, unknown > | null,
	...children: CompositionElement[],
];

export type CompositionElement = PrimitiveChild | ElementTuple;

/**
 * Components that render directly as `<Name …/>`. Flat components are either
 * simple primitives (`Badge`, `Stack`) or full React components exported by
 * their canonical name from a `@wordpress/*` package.
 *
 * Must stay in sync with `preview-src/shell.tsx`. Manually maintained for now;
 * the rubric is whatever carries the Storybook `manifest` tag in the
 * [components manifest]. Drift is possible but acceptable — consumers of the
 * MCP package tend to upgrade frequently.
 *
 * [components manifest]: https://wordpress.github.io/gutenberg/manifests/components.json
 */
const FLAT_COMPONENTS: ReadonlySet< string > = new Set( [
	// @wordpress/ui
	'Badge',
	'Stack',
	'Text',
	'VisuallyHidden',
	// @wordpress/components
	'BaseControl',
	'Button',
	'CheckboxControl',
	'ColorIndicator',
	'ColorPalette',
	'ColorPicker',
	'ComboboxControl',
	'ConfirmDialog',
	'CustomSelectControl',
	'Dropdown',
	'DropdownContentWrapper',
	'ExternalLink',
	'FormFileUpload',
	'FormToggle',
	'FormTokenField',
	'GradientPicker',
	'HStack',
	'Icon',
	'InputControl',
	'InputControlPrefixWrapper',
	'InputControlSuffixWrapper',
	'Item',
	'ItemGroup',
	'MenuGroup',
	'MenuItem',
	'MenuItemsChoice',
	'Modal',
	'Notice',
	'NoticeList',
	'NumberControl',
	'Panel',
	'PanelBody',
	'PanelRow',
	'Popover',
	'ProgressBar',
	'RadioControl',
	'RangeControl',
	'SearchControl',
	'SelectControl',
	'Snackbar',
	'Spinner',
	'TextControl',
	'TextHighlight',
	'TextareaControl',
	'ToggleControl',
	'ToggleGroupControl',
	'ToggleGroupControlOption',
	'ToggleGroupControlOptionIcon',
	'Tooltip',
	'TreeGrid',
	'TreeGridCell',
	'TreeGridRow',
	'TreeSelect',
	'Truncate',
	'UnitControl',
	'VStack',
] );

/**
 * Compound components exported as a namespace. The top-level identifier is
 * used only as a container; elements must be referenced with a dotted member
 * name (e.g. `Card.Root`, not bare `Card`).
 */
export const COMPOUND_COMPONENTS: Readonly<
	Record< string, ReadonlySet< string > >
> = {
	// @wordpress/ui
	Card: new Set( [ 'Root', 'Header', 'Content', 'FullBleed', 'Title' ] ),
	Collapsible: new Set( [ 'Root', 'Trigger', 'Panel' ] ),
	CollapsibleCard: new Set( [
		'Root',
		'Header',
		'HeaderDescription',
		'Content',
	] ),
	// @wordpress/components
	Navigator: new Set( [ 'Screen', 'Button', 'BackButton' ] ),
};

/**
 * Flattened set of every valid component name — both bare (`"Button"`) and
 * dotted (`"Card.Root"`). Exposed for error messages and tool descriptions.
 */
export const KNOWN_COMPONENTS: ReadonlySet< string > = new Set( [
	...FLAT_COMPONENTS,
	...Object.entries( COMPOUND_COMPONENTS ).flatMap( ( [ ns, members ] ) =>
		[ ...members ].map( ( m ) => `${ ns }.${ m }` )
	),
] );

/**
 * Attempt to coerce a root-level JSON-encoded string to its parsed value.
 * Some MCP hosts/models stringify structured tool arguments despite the
 * schema; when that happens the whole composition arrives as a string that
 * looks like `'["Stack", ...]'`. We try to parse it once (only at the root,
 * and only when it looks like an array or object) and fall back to the
 * original value if parsing fails — primitive string leaves such as button
 * labels are preserved exactly.
 *
 * @param input - The raw value handed to the tool / bridge.
 * @return Either a parsed structured value or the original input.
 */
export function coerceComposition( input: unknown ): unknown {
	if ( typeof input !== 'string' ) {
		return input;
	}
	const trimmed = input.trim();
	if (
		! trimmed.startsWith( '[' ) &&
		! trimmed.startsWith( '{' )
	) {
		return input;
	}
	try {
		return JSON.parse( trimmed );
	} catch {
		return input;
	}
}

/**
 * Validate an unknown input as a composition tree. Throws a descriptive error
 * if the value is not a valid `CompositionElement`. On success, the returned
 * value is the same reference, narrowed to the typed shape.
 *
 * @param input - The value to validate.
 * @param path  - Internal: path for error messages (composition root is `$`).
 * @return The validated composition.
 */
export function validateComposition(
	input: unknown,
	path = '$'
): CompositionElement {
	if (
		typeof input === 'string' ||
		typeof input === 'number' ||
		typeof input === 'boolean' ||
		input === null
	) {
		return input;
	}

	if ( ! Array.isArray( input ) ) {
		throw new Error(
			`Invalid composition at ${ path }: expected a primitive or [name, props, ...children] tuple.`
		);
	}

	if ( input.length < 1 || typeof input[ 0 ] !== 'string' ) {
		throw new Error(
			`Invalid composition at ${ path }: tuple must start with a component name string.`
		);
	}

	const name = input[ 0 ];
	if ( ! KNOWN_COMPONENTS.has( name ) ) {
		throw new Error(
			`Invalid composition at ${ path }: unknown component "${ name }". Known components: ${ [
				...KNOWN_COMPONENTS,
			]
				.sort()
				.join( ', ' ) }.`
		);
	}

	const props = input[ 1 ];
	if (
		props !== undefined &&
		props !== null &&
		( typeof props !== 'object' || Array.isArray( props ) )
	) {
		throw new Error(
			`Invalid composition at ${ path }: props (position 1) must be an object, null, or omitted.`
		);
	}

	for ( let i = 2; i < input.length; i++ ) {
		validateComposition( input[ i ], `${ path }[${ name }].children[${ i - 2 }]` );
	}

	return input as ElementTuple;
}

/**
 * Render a composition as pretty-printed JSX source text. Provided alongside
 * the visual preview as a code artifact the designer can hand off. Attribute
 * values that aren't plain strings are serialized with `JSON.stringify` and
 * wrapped in curly braces.
 *
 * @param el     - The composition element.
 * @param indent - Indentation level (used during recursion).
 * @return JSX source text.
 */
export function toJsx( el: CompositionElement, indent = 0 ): string {
	const pad = '\t'.repeat( indent );

	if ( typeof el === 'string' ) {
		return pad + el;
	}
	if ( el === null || typeof el !== 'object' ) {
		return pad + String( el );
	}

	const [ name, rawProps, ...children ] = el;
	const props = rawProps || {};
	const attrs = Object.entries( props ).map( ( [ key, value ] ) => {
		if ( typeof value === 'string' ) {
			return ` ${ key }="${ value.replace( /"/g, '&quot;' ) }"`;
		}
		if ( value === true ) {
			return ` ${ key }`;
		}
		return ` ${ key }={${ JSON.stringify( value ) }}`;
	} );
	const attrString = attrs.join( '' );

	if ( children.length === 0 ) {
		return `${ pad }<${ name }${ attrString } />`;
	}

	const childLines = children
		.map( ( child ) => toJsx( child, indent + 1 ) )
		.join( '\n' );
	return `${ pad }<${ name }${ attrString }>\n${ childLines }\n${ pad }</${ name }>`;
}
