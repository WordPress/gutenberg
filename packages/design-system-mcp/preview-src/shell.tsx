/**
 * Preview shell entry.
 *
 * Bundled once at package-publish time into `build-preview/shell.js` and
 * `build-preview/shell.css` and served to the host inside a static
 * `ui://wordpress-design-system/preview` resource. At runtime this module:
 *
 * 1. Connects to the host via the MCP Apps SDK (`@modelcontextprotocol/ext-apps`).
 * 2. Listens for `toolinput` notifications carrying the composition JSON
 *    tuple tree the model passed to `preview_composition`.
 * 3. Walks the tuple tree and dispatches against a local component map.
 *
 * The composition is delivered over the Apps bridge rather than being baked
 * into the HTML, so the same resource URI serves every tool call.
 */

import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';

import {
	App,
	applyDocumentTheme,
	applyHostFonts,
	applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps/app-with-deps';
import type { McpUiHostContext } from '@modelcontextprotocol/ext-apps';

import {
	Badge,
	Card,
	Collapsible,
	CollapsibleCard,
	Stack,
	Text,
	VisuallyHidden,
} from '@wordpress/ui';

import {
	BaseControl,
	Button,
	CheckboxControl,
	ColorIndicator,
	ColorPalette,
	ColorPicker,
	ComboboxControl,
	CustomSelectControl,
	Dropdown,
	ExternalLink,
	FormFileUpload,
	FormToggle,
	FormTokenField,
	GradientPicker,
	Icon,
	MenuGroup,
	MenuItem,
	MenuItemsChoice,
	Modal,
	Navigator,
	Notice,
	NoticeList,
	Panel,
	PanelBody,
	PanelRow,
	Popover,
	ProgressBar,
	RadioControl,
	RangeControl,
	SearchControl,
	SelectControl,
	Snackbar,
	Spinner,
	TextControl,
	TextHighlight,
	TextareaControl,
	ToggleControl,
	Tooltip,
	TreeSelect,
	__experimentalConfirmDialog as ConfirmDialog,
	__experimentalDropdownContentWrapper as DropdownContentWrapper,
	__experimentalHStack as HStack,
	__experimentalInputControl as InputControl,
	__experimentalInputControlPrefixWrapper as InputControlPrefixWrapper,
	__experimentalInputControlSuffixWrapper as InputControlSuffixWrapper,
	__experimentalItem as Item,
	__experimentalItemGroup as ItemGroup,
	__experimentalNumberControl as NumberControl,
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
	__experimentalToggleGroupControlOptionIcon as ToggleGroupControlOptionIcon,
	__experimentalTreeGrid as TreeGrid,
	__experimentalTreeGridCell as TreeGridCell,
	__experimentalTreeGridRow as TreeGridRow,
	__experimentalTruncate as Truncate,
	__experimentalUnitControl as UnitControl,
	__experimentalVStack as VStack,
} from '@wordpress/components';

import {
	coerceComposition,
	COMPOUND_COMPONENTS,
	validateComposition,
	type CompositionElement,
} from '../src/preview/composition';

/**
 * Lookup table for every renderable component the preview shell supports.
 *
 * Values may be either a React component (flat) or a namespace object whose
 * members are themselves React components (compound). The dispatcher walks
 * dotted composition names like `"Card.Root"` into the namespace.
 */
const COMPONENTS: Record< string, React.ComponentType< any > | object > = {
	// @wordpress/ui (flat)
	Badge,
	Stack,
	Text,
	VisuallyHidden,
	// @wordpress/ui (compound namespaces)
	Card,
	Collapsible,
	CollapsibleCard,
	// @wordpress/components (flat)
	BaseControl,
	Button,
	CheckboxControl,
	ColorIndicator,
	ColorPalette,
	ColorPicker,
	ComboboxControl,
	ConfirmDialog,
	CustomSelectControl,
	Dropdown,
	DropdownContentWrapper,
	ExternalLink,
	FormFileUpload,
	FormToggle,
	FormTokenField,
	GradientPicker,
	HStack,
	Icon,
	InputControl,
	InputControlPrefixWrapper,
	InputControlSuffixWrapper,
	Item,
	ItemGroup,
	MenuGroup,
	MenuItem,
	MenuItemsChoice,
	Modal,
	Notice,
	NoticeList,
	NumberControl,
	Panel,
	PanelBody,
	PanelRow,
	Popover,
	ProgressBar,
	RadioControl,
	RangeControl,
	SearchControl,
	SelectControl,
	Snackbar,
	Spinner,
	TextControl,
	TextHighlight,
	TextareaControl,
	ToggleControl,
	ToggleGroupControl,
	ToggleGroupControlOption,
	ToggleGroupControlOptionIcon,
	Tooltip,
	TreeGrid,
	TreeGridCell,
	TreeGridRow,
	TreeSelect,
	Truncate,
	UnitControl,
	VStack,
	// @wordpress/components (compound namespaces)
	Navigator,
};

/**
 * Resolve a composition name (flat or dotted) to a React component. Throws
 * if the name doesn't correspond to a component the shell knows how to
 * render — including the case where a caller passes the bare namespace
 * identifier (e.g. `"Card"`) that only makes sense as a dotted path.
 *
 * The flat-vs-compound distinction is driven by `COMPOUND_COMPONENTS` in
 * `composition.ts`, not by the runtime type of the exported value. Many
 * design-system components are `forwardRef`/`memo`-wrapped and therefore
 * plain objects, so `typeof === 'function'` is not a reliable discriminator.
 */
function resolveComponent( name: string ): React.ComponentType< any > {
	const [ root, member ] = name.split( '.' );
	const entry = COMPONENTS[ root ];
	if ( entry === undefined ) {
		throw new Error( `Unknown component: ${ name }` );
	}
	const isCompound = Object.prototype.hasOwnProperty.call(
		COMPOUND_COMPONENTS,
		root
	);
	if ( member === undefined ) {
		if ( isCompound ) {
			throw new Error(
				`"${ name }" is a compound component; use a dotted member like "${ root }.Root" instead.`
			);
		}
		return entry as React.ComponentType< any >;
	}
	if ( ! isCompound ) {
		throw new Error(
			`"${ root }" is not a compound component; drop the ".${ member }" suffix.`
		);
	}
	const sub = ( entry as Record< string, unknown > )[ member ];
	if ( sub === undefined ) {
		throw new Error( `Unknown component: ${ name }` );
	}
	return sub as React.ComponentType< any >;
}

/**
 * Turn a validated composition tuple into a React element tree.
 *
 * @param node - A composition node (tuple or primitive).
 * @param key  - Optional React key for sibling identity.
 */
function toElement(
	node: CompositionElement,
	key?: React.Key
): React.ReactNode {
	if ( node === null || typeof node !== 'object' ) {
		return node as React.ReactNode;
	}
	const [ name, rawProps, ...children ] = node;
	const Component = resolveComponent( name );
	const props = { ...( rawProps || {} ), key } as Record< string, unknown >;
	const childElements = children.map( ( child, index ) =>
		toElement( child, index )
	);
	return React.createElement( Component, props, ...childElements );
}

function ErrorView( { message }: { message: string } ) {
	return React.createElement(
		'pre',
		{ className: 'wpds-preview-error' },
		`Preview error: ${ message }`
	);
}

const rootEl = document.getElementById( 'root' );
if ( ! rootEl ) {
	throw new Error( 'Preview root element is missing from the HTML shell.' );
}

const root: Root = createRoot( rootEl );

function renderComposition( composition: unknown ): void {
	try {
		const coerced = coerceComposition( composition );
		const validated = validateComposition( coerced );
		root.render( toElement( validated ) );
	} catch ( err ) {
		const message = err instanceof Error ? err.message : String( err );
		root.render( React.createElement( ErrorView, { message } ) );
	}
}

function applyHostContext( ctx: McpUiHostContext ): void {
	if ( ctx.theme ) {
		applyDocumentTheme( ctx.theme );
	}
	if ( ctx.styles?.variables ) {
		applyHostStyleVariables( ctx.styles.variables );
	}
	if ( ctx.styles?.css?.fonts ) {
		applyHostFonts( ctx.styles.css.fonts );
	}
	if ( ctx.safeAreaInsets ) {
		const { top, right, bottom, left } = ctx.safeAreaInsets;
		document.body.style.padding = `${ top }px ${ right }px ${ bottom }px ${ left }px`;
	}
}

const app = new App( {
	name: 'WordPress Design System Preview',
	version: '0.1.0',
} );

app.addEventListener( 'toolinput', ( params ) => {
	const args = params.arguments as
		| { composition?: unknown }
		| undefined;
	if ( args && 'composition' in args ) {
		renderComposition( args.composition );
	}
} );

app.addEventListener( 'hostcontextchanged', ( ctx ) => {
	applyHostContext( ctx );
} );

app.onerror = ( err ) => {
	console.error( '[wpds-preview]', err );
};

app.onteardown = async () => ( {} );

app.connect().then( () => {
	const ctx = app.getHostContext();
	if ( ctx ) {
		applyHostContext( ctx );
	}
} );
