import type { ComponentType, ReactElement } from 'react';
import type { WPKeycodeModifier } from '@wordpress/keycodes';
import type { ShortcodeAttrs, ShortcodeMatch } from '@wordpress/shortcode';
import type { RichTextData } from '@wordpress/rich-text';

/**
 * An edit in one block controller's coordinate space. Null parent
 * means the controller root; null before means append. IDs identify blocks,
 * not array offsets. Operations in a batch must be applied in order.
 *
 * Attribute edits carry values, not text deltas. The engine must diff text
 * against previousValue, then reconcile that edit with its shared document.
 */
export type BlockOperation =
	| {
			type: 'insert';
			block: Block;
			parent: string | null;
			before: string | null;
	  }
	| { type: 'remove'; clientId: string }
	| {
			type: 'set-block-property';
			clientId: string;
			property: Exclude<
				keyof Block,
				'clientId' | 'attributes' | 'innerBlocks'
			>;
			previousValue: unknown;
			value: unknown;
	  }
	| {
			type: 'set-attribute';
			clientId: string;
			attribute: string;
			previousValue: unknown;
			value: unknown;
	  }
	| {
			type: 'move';
			clientId: string;
			parent: string | null;
			before: string | null;
	  };

/**
 * An icon type definition. One of a Dashicon slug, an element,
 * or a component.
 *
 * @see https://developer.wordpress.org/resource/dashicons/
 */
export type Icon = string | ReactElement | ComponentType;

/**
 * Render behavior of a block type icon; one of a Dashicon slug, an element,
 * or a component.
 */
export type BlockTypeIconRender = Icon;

/**
 * An object describing a normalized block type icon.
 */
export interface BlockTypeIconDescriptor {
	/**
	 * Render behavior of the icon,
	 * one of a Dashicon slug, an element, or a component.
	 */
	src: BlockTypeIconRender;
	/**
	 * Optimal background hex string color when displaying icon.
	 */
	background?: string;
	/**
	 * Optimal foreground hex string color when displaying icon.
	 */
	foreground?: string;
	/**
	 * Optimal shadow hex string color when displaying icon.
	 */
	shadowColor?: string;
}

/**
 * Value to use to render the icon for a block type in an editor interface,
 * either a Dashicon slug, an element, a component, or an object describing
 * the icon.
 */
export type BlockTypeIcon = BlockTypeIconDescriptor | BlockTypeIconRender;

/**
 * Named block variation scopes.
 */
export type BlockVariationScope = 'block' | 'inserter' | 'transform';

/**
 * A key combination that triggers a block shortcut.
 */
export interface BlockShortcutKeyCombination {
	/**
	 * The modifier the character is pressed with. When omitted, the character
	 * is matched on its own.
	 */
	modifier?: WPKeycodeModifier;
	/**
	 * The character, e.g. `2`, or a special key such as `escape`.
	 */
	character: string;
}

/**
 * A keyboard shortcut declared by a block variation or a block transform.
 *
 * Shortcuts are registered with the `core/keyboard-shortcuts` store while the
 * block editor is mounted, and apply to the selected block.
 *
 * The same shortcut may be declared in more than one place, so long as every
 * declaration agrees on the key combination and description. A shortcut that
 * both switches a block's type and picks a variation of it is declared twice:
 * once on the variation, for a block that is already of that type, and once on
 * the transform that produces it.
 */
export interface BlockShortcut {
	/**
	 * The unique and machine-readable shortcut name, e.g.
	 * `core/block-editor/transform-heading-to-paragraph`.
	 */
	name: string;
	/**
	 * A human-readable description, shown in the keyboard shortcuts help
	 * modal.
	 */
	description: string;
	/**
	 * The key combination that triggers the shortcut.
	 */
	keyCombination: BlockShortcutKeyCombination;
	/**
	 * Alternative key combinations that trigger the same shortcut.
	 */
	aliases?: BlockShortcutKeyCombination[];
	/**
	 * The variation of the produced block type this shortcut targets. Only
	 * meaningful on a block transform, where it lets one transform carry a
	 * shortcut per variation of the block it produces. Defaults to the
	 * transform's own `variationName`.
	 */
	variationName?: string;
}

/**
 * An object describing a variation defined for the block type.
 */
export interface BlockVariation<
	Attributes extends Record< string, unknown > = Record< string, unknown >,
> {
	/**
	 * The unique and machine-readable name.
	 */
	name: string;
	/**
	 * A human-readable variation title.
	 */
	title: string;
	/**
	 * A detailed variation description.
	 */
	description?: string;
	/**
	 * Block type category classification,
	 * used in search interfaces to arrange
	 * block types by category.
	 */
	category?: string;
	/**
	 * An icon helping to visualize the variation.
	 */
	icon?: BlockTypeIcon;
	/**
	 * Indicates whether the current variation is
	 * the default one. Defaults to `false`.
	 */
	isDefault?: boolean;
	/**
	 * Values which override block attributes.
	 */
	attributes?: Partial< Attributes >;
	/**
	 * Initial configuration of nested blocks.
	 */
	innerBlocks?: Array< unknown[] >;
	/**
	 * Static HTML fragments interleaved with inner blocks, where `null`
	 * entries mark inner block positions. Only applies to the Custom HTML
	 * block.
	 */
	innerContent?: Array< string | null >;
	/**
	 * Example provides structured data for
	 * the block preview. You can set to
	 * `undefined` to disable the preview shown
	 * for the block type.
	 */
	example?: Record< string, unknown >;
	/**
	 * The list of scopes where the variation
	 * is applicable. When not provided, it
	 * assumes all available scopes.
	 */
	scope?: BlockVariationScope[];
	/**
	 * A keyboard shortcut that applies this variation to the selected block.
	 *
	 * It only applies to blocks that are already of this block type, and does
	 * nothing when `isActive` reports the variation as already active. To reach
	 * the variation from another block type, declare the same shortcut on a
	 * block transform that produces this one.
	 */
	shortcut?: BlockShortcut;
	/**
	 * An array of terms (which can be translated)
	 * that help users discover the variation
	 * while searching.
	 */
	keywords?: string[];
	/**
	 * This can be a function or an array of block attributes.
	 * Function that accepts a block's attributes and the
	 * variation's attributes and determines if a variation is active.
	 * We can also use a `string[]` to tell which attributes
	 * should be compared as a shorthand.
	 */
	isActive?:
		| ( (
				blockAttributes: Attributes,
				variationAttributes: Attributes
		  ) => boolean )
		| string[];
	/**
	 * The source of the variation, added internally.
	 */
	source?: string;
}

/**
 * Block attribute definition.
 */
export interface BlockAttribute {
	type?: string | string[];
	source?: string;
	selector?: string;
	attribute?: string;
	default?: unknown;
	role?: string;
	__experimentalRole?: string;
	query?: Record< string, BlockAttribute >;
	items?: BlockAttribute;
	/**
	 * Definitions of the properties of an `object` attribute, by name.
	 */
	properties?: Record< string, BlockAttribute >;
	/**
	 * Whether no two items of an `array` attribute are the same. During
	 * real-time collaboration, the items that collaborators add to or remove
	 * from such a list at the same time are all kept. Without it, one
	 * collaborator's list replaces the other's.
	 *
	 * Items must be strings or numbers.
	 */
	uniqueItems?: boolean;
	enum?: unknown[];
	multiline?: string;
	__unstablePreserveWhiteSpace?: boolean;
}

/**
 * The properties shared by every kind of block transform.
 *
 * Internal: consumers narrow a `BlockTransform` on its `type` and get one of the
 * variants below, or write helpers generic over `BlockTransform` itself.
 */
interface BlockTransformBase {
	/**
	 * The transform's priority. A lower number means a higher priority.
	 * Defaults to `10`.
	 */
	priority?: number;
}

interface BlockBlockTransformBase extends BlockTransformBase {
	type: 'block';
	/**
	 * The names of the block types the transform applies to (`from`) or
	 * produces (`to`). A single entry of `*` makes it a wildcard transform,
	 * matching any block type.
	 */
	blocks: string[];
	/**
	 * The target block variation name for transforms that produce a variation
	 * of the transformed block type.
	 */
	variationName?: string;
	/**
	 * Keyboard shortcuts that apply this transform to the selected block.
	 *
	 * On a `to` transform they apply to the block declaring it, and produce the
	 * first entry of `blocks`. On a `from` transform they apply to any block
	 * listed in `blocks`, and produce the block declaring it. Each shortcut may
	 * target a different variation of the produced block through its own
	 * `variationName`, which is what lets one transform carry a shortcut per
	 * variation without appearing more than once in the block switcher.
	 */
	shortcuts?: BlockShortcut[];
}

/**
 * A block-to-block transform for a single selected block.
 */
export interface SingleBlockBlockTransform<
	Attributes extends Record< string, unknown > = Record< string, unknown >,
> extends BlockBlockTransformBase {
	/**
	 * Whether the transform applies to a selection of multiple blocks.
	 */
	isMultiBlock?: false;
	isMatch?: ( attributes: Attributes, block: Block ) => boolean;
	transform?: (
		attributes: Attributes,
		innerBlocks: Block[]
	) => Block | Block[];
	/**
	 * Takes over the conversion entirely, receiving the source block instead
	 * of its attributes. Used by the Group block.
	 */
	__experimentalConvert?: ( blocks: Block ) => Block | Block[];
}

/**
 * A block-to-block transform for a selection of multiple blocks.
 */
export interface MultiBlockBlockTransform<
	Attributes extends Record< string, unknown > = Record< string, unknown >,
> extends BlockBlockTransformBase {
	/**
	 * Whether the transform applies to a selection of multiple blocks, in which
	 * case `isMatch` and `transform` receive arrays.
	 */
	isMultiBlock: true;
	isMatch?: ( attributes: Attributes[], block: Block[] ) => boolean;
	transform?: (
		attributes: Attributes[],
		innerBlocks: Block[][]
	) => Block | Block[];
	/**
	 * Takes over the conversion entirely, receiving the source blocks instead
	 * of their attributes. Used by the Group block.
	 */
	__experimentalConvert?: ( blocks: Block[] ) => Block | Block[];
}

/**
 * A transform from or to another block type, shown in the block switcher.
 */
export type BlockBlockTransform<
	Attributes extends Record< string, unknown > = Record< string, unknown >,
> =
	| SingleBlockBlockTransform< Attributes >
	| MultiBlockBlockTransform< Attributes >;

interface NonBlockTransformBase extends BlockTransformBase {
	isMultiBlock?: undefined;
}

/**
 * A transform triggered by typing a value in a block and pressing Enter.
 */
export interface BlockEnterTransform extends NonBlockTransformBase {
	type: 'enter';
	/**
	 * The pattern the typed value has to match for the transform to apply.
	 */
	regExp: RegExp;
	transform?: ( value: { content: string } ) => Block | Block[];
}

/**
 * A transform from files dropped or pasted into the editor.
 */
export interface BlockFilesTransform extends NonBlockTransformBase {
	type: 'files';
	isMatch?: ( files: File[] ) => boolean;
	transform?: (
		files: File[],
		onChange?: ( id: string, attributes: Record< string, unknown > ) => void
	) => Block | Block[];
}

/**
 * A transform triggered by typing text that matches a pattern.
 */
export interface BlockInputTransform extends NonBlockTransformBase {
	type: 'input';
	/**
	 * The pattern the whole text has to match for the transform to apply.
	 */
	regExp: RegExp;
	transform: () => Block | Block[];
}

/**
 * A transform triggered by typing a prefix followed by a space.
 */
export interface BlockPrefixTransform extends NonBlockTransformBase {
	type: 'prefix';
	/**
	 * The prefix that triggers the transform, e.g. `#` or `>`.
	 */
	prefix: string;
	transform?: ( content: string ) => Block | Block[];
}

/**
 * Options accepted by the raw handlers, `rawHandler` and `pasteHandler`.
 */
export interface RawHandlerOptions {
	/**
	 * The HTML to convert.
	 */
	HTML?: string;
	/**
	 * Plain text version of the content.
	 */
	plainText?: string;
	/**
	 * Whether to handle the content as blocks or as inline content.
	 *
	 * - `AUTO`: decide based on the content passed.
	 * - `INLINE`: always handle as inline content, and return a string.
	 * - `BLOCKS`: always handle as blocks, and return an array of blocks.
	 */
	mode?: 'AUTO' | 'INLINE' | 'BLOCKS';
	/**
	 * The tag into which the content will be inserted.
	 */
	tagName?: string;
}

/**
 * A raw handler, either `rawHandler` or `pasteHandler`. A `raw` transform
 * receives one as the second argument of its `transform`, to convert nested
 * content the same way the surrounding content is converted.
 */
export type RawHandler = ( options: RawHandlerOptions ) => Block[] | string;

/**
 * A transform from raw HTML, used when pasting content into the editor.
 */
export interface BlockRawTransform extends NonBlockTransformBase {
	type: 'raw';
	/**
	 * A CSS selector the pasted node has to match. Used as a fallback when
	 * `isMatch` is not provided.
	 */
	selector?: string;
	/**
	 * The HTML the transform is allowed to keep, either as a schema or as a
	 * function returning one.
	 */
	schema?:
		| Record< string, unknown >
		| ( ( args: {
				phrasingContentSchema: Record< string, unknown >;
				isPaste: boolean;
		  } ) => Record< string, unknown > );
	isMatch?: ( node: Element ) => boolean;
	transform?: ( node: Element, handler: RawHandler ) => Block | Block[];
}

/**
 * A block attribute of a shortcode transform, which may source its value from
 * the matched shortcode instead of the block's markup.
 */
export interface ShortcodeTransformAttribute extends BlockAttribute {
	/**
	 * Returns the attribute value for the matched shortcode.
	 */
	shortcode?: (
		attributes: ShortcodeAttrs,
		match: ShortcodeMatch
	) => unknown;
}

/**
 * A transform from a shortcode found in the pasted or raw content.
 */
export interface BlockShortcodeTransform extends NonBlockTransformBase {
	type: 'shortcode';
	/**
	 * The shortcode tag, or tags, the transform matches. Each entry is used as
	 * a regular expression, so it may match a family of tags.
	 */
	tag: string | string[];
	/**
	 * The block attributes to source from the matched shortcode. Ignored when
	 * `transform` is provided.
	 */
	attributes?: Record< string, ShortcodeTransformAttribute >;
	isMatch?: ( attributes: ShortcodeAttrs ) => boolean;
	transform?: (
		attributes: ShortcodeAttrs,
		match: ShortcodeMatch
	) => Block | Block[];
}

/**
 * A block transform object. The `type` property discriminates between the kinds
 * of transform, each of which declares its own fields.
 */
export type BlockTransform<
	Attributes extends Record< string, unknown > = Record< string, unknown >,
> =
	| BlockBlockTransform< Attributes >
	| BlockEnterTransform
	| BlockFilesTransform
	| BlockInputTransform
	| BlockPrefixTransform
	| BlockRawTransform
	| BlockShortcodeTransform;

/**
 * A block transform as returned by `getBlockTransforms`, which stamps the name
 * of the block type declaring the transform onto it.
 */
export type NormalizedBlockTransform<
	Transform extends BlockTransform = BlockTransform,
> = Transform & { blockName: string };

/**
 * Internal type for the innerBlocks property inside of the example.
 *
 * @see BlockType.example
 */
export type BlockExampleInnerBlock = Partial<
	Omit< BlockType, 'attributes' >
> &
	Pick< BlockType, 'name' > & {
		attributes?: Record< string, unknown >;
		innerBlocks?: BlockExampleInnerBlock[];
	};

export interface BlockType<
	Attributes extends Record< string, unknown > = Record< string, unknown >,
> {
	/**
	 * The version of the Block API used by the block.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#api-version
	 */
	apiVersion?: number;
	/**
	 * Block type attributes.
	 */
	attributes: {
		[ k in keyof Attributes ]: BlockAttribute;
	};
	/**
	 * Block type category classification,
	 * used in search interfaces to arrange
	 * block types by category.
	 */
	category: string;
	/**
	 * Deprecated versions.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-deprecation/
	 */
	deprecated?: BlockDeprecation< Attributes >[];
	/**
	 * A detailed block type description.
	 */
	description?: string;
	/**
	 * Component to render in the editor.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-edit-save/#edit
	 */
	edit?: ComponentType< BlockEditProps< Attributes > >;
	/**
	 * Block type editor script definition.
	 * It will only be enqueued in the context of the editor.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#editor-script
	 */
	editorScript?: string | string[];
	/**
	 * Block type editor style definition.
	 * It will only be enqueued in the context of the editor.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#editor-style
	 */
	editorStyle?: string | string[];
	/**
	 * Example provides structured data for the block preview.
	 * When not defined then no preview is shown.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#example
	 */
	example?: Partial< Omit< BlockType, 'attributes' > > & {
		/**
		 * Attribute values for the block preview.
		 */
		attributes?: Partial< Attributes >;
		innerBlocks?: BlockExampleInnerBlock[];
		/**
		 * Static HTML fragments interleaved with inner blocks, where `null`
		 * entries mark inner block positions. Only applies to the Custom HTML
		 * block.
		 */
		innerContent?: Array< string | null >;
		/**
		 * The width of the preview container in pixels.
		 */
		viewportWidth?: number;
	};
	/**
	 * Block type icon.
	 */
	icon: BlockTypeIconDescriptor;
	/**
	 * Additional keywords to produce block
	 * type as result in search interfaces.
	 */
	keywords?: string[];
	/**
	 * Block type's namespaced name.
	 */
	name: string;
	/**
	 * Setting `parent` lets a block require that it is only
	 * available when nested within the specified blocks.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#parent
	 */
	parent?: string[];
	/**
	 * Setting `ancestor` lets a block require that it is only
	 * available when nested within the specified blocks.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#ancestor
	 */
	ancestor?: string[];
	/**
	 * Allowed child block types.
	 */
	allowedBlocks?: string[];
	/**
	 * Initial child blocks created when an empty block of this type
	 * is inserted, as a list of `[ name, attributes, innerTemplate ]`
	 * items.
	 */
	template?: Array<
		[ string, Record< string, unknown >?, Array< unknown >? ]
	>;
	/**
	 * Whether the selection should move into the first block created from
	 * the template when it is inserted.
	 */
	templateInsertUpdatesSelection?: boolean;
	/**
	 * Context provided for available access by descendants of
	 * blocks of this type, in the form of an object which maps
	 * a context name to one of the block's own attributes.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#provides-context
	 */
	providesContext?: Record< string, keyof Attributes >;
	/**
	 * Component to render on the frontend.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-edit-save/#save
	 */
	save: ComponentType< BlockSaveProps< Attributes > >;
	/**
	 * Block type frontend script definition.
	 * It will be enqueued both in the editor and when viewing
	 * the content on the front of the site.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#script
	 */
	script?: string | string[];
	/**
	 * Block type frontend style definition.
	 * It will be enqueued both in the editor and when viewing
	 * the content on the front of the site.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#style
	 */
	style?: string | string[];
	/**
	 * Block type frontend script definition.
	 * It will only be enqueued when viewing the content on
	 * the front of the site.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#view-script
	 */
	viewScript?: string | string[];
	/**
	 * Block type frontend module script definition.
	 * It will only be enqueued when viewing the content on
	 * the front of the site.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#view-script-module
	 */
	viewScriptModule?: string | string[];
	/**
	 * Block type view style definition.
	 * It will only be enqueued when viewing the content on
	 * the front of the site.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#view-style
	 */
	viewStyle?: string | string[];
	/**
	 * PHP file to use when rendering the block type on the server
	 * to show on the front end.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#render
	 */
	render?: string;
	/**
	 * Block styles.
	 *
	 * @see https://wordpress.org/gutenberg/handbook/extensibility/extending-blocks/#block-style-variations
	 */
	styles?: BlockStyle[];
	/**
	 * Block supports configuration.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/
	 */
	supports?: BlockSupports;
	/**
	 * Block hooks configuration.
	 */
	blockHooks?: Record< string, string >;
	/**
	 * The gettext text domain of the plugin/block.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#text-domain
	 */
	textdomain?: string;
	/**
	 * Human-readable block type label.
	 */
	title: string;
	/**
	 * Transforms configuration.
	 */
	transforms?: {
		/**
		 * Transforms from another block type to this block type.
		 */
		from?: BlockTransform[];
		/**
		 * Transforms from this block type to another block type.
		 */
		to?: BlockTransform< Attributes >[];
		/**
		 * Returns the blocks that replace this block when it is ungrouped.
		 */
		ungroup?: ( attributes: Attributes, innerBlocks: Block[] ) => Block[];
	};
	/**
	 * Array of the names of context values to inherit from
	 * an ancestor provider.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#context
	 */
	usesContext?: string[];
	/**
	 * Block selectors for styles.
	 */
	selectors?: Record< string, string | Record< string, string > >;
	/**
	 * The current version number of the block, such as 1.0 or 1.0.3.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-metadata/#version
	 */
	version?: string;
	/**
	 * The list of block variations.
	 */
	variations?: BlockVariation< Attributes >[];
	/**
	 * Sets attributes on the topmost parent element of the current block.
	 */
	getEditWrapperProps?: (
		attrs: Attributes
	) => Record< string, string | number | boolean > | undefined;
	/**
	 * A function that defines how new attributes are merged with existing ones.
	 */
	merge?: (
		attributes: Attributes,
		attributesToMerge: Attributes
	) => Partial< Attributes >;
	/**
	 * Custom block label callback function.
	 */
	label?: (
		attributes: Attributes,
		options: { context: string }
	) => string | RichTextData | void;
	/**
	 * Custom block label callback function.
	 *
	 * @deprecated Use `label` instead.
	 */
	__experimentalLabel?: (
		attributes: Attributes,
		options: { context: string }
	) => string | RichTextData | void;
}

/**
 * Block type deprecation handler.
 *
 * Defines migration of deprecated blocks to the current version.
 *
 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-deprecation/
 */
export interface BlockDeprecation<
	NewAttributes extends Record< string, unknown > = Record< string, unknown >,
	OldAttributes extends Record< string, unknown > = Record< string, unknown >,
>
	extends
		Pick< BlockType< OldAttributes >, 'attributes' | 'supports' >,
		Partial< Pick< BlockType< OldAttributes >, 'save' > > {
	/**
	 * A function which, given the attributes and inner blocks of the
	 * parsed block, returns true if the deprecation can handle the
	 * block migration.
	 */
	isEligible?: ( attributes: OldAttributes, innerBlocks: Block[] ) => boolean;
	/**
	 * A function which, given the old attributes and inner blocks,
	 * returns either the new attributes, a tuple of
	 * [attributes, innerBlocks] compatible with the block, or undefined
	 * to retain the parsed attributes unchanged.
	 */
	migrate?: (
		attributes: OldAttributes,
		innerBlocks: Block[]
	) => NewAttributes | [ NewAttributes, Block[] ] | undefined;
	/**
	 * The block API version.
	 */
	apiVersion?: number;
}

/**
 * A fully parsed block instance.
 */
export interface Block<
	Attributes extends Record< string, unknown > = Record< string, unknown >,
> {
	/**
	 * Unique client identifier.
	 */
	clientId: string;
	/**
	 * Block name.
	 */
	name: string;
	/**
	 * Whether the block is valid.
	 */
	isValid: boolean;
	/**
	 * Block attributes.
	 */
	attributes: Attributes;
	/**
	 * Inner blocks.
	 */
	innerBlocks: Block[];
	/**
	 * Static HTML fragments interleaved with inner blocks, for the Custom HTML
	 * block. `null` entries mark the positions of the inner blocks within the
	 * static markup. When present, this is the canonical source of the block's
	 * own markup and is used for serialization instead of the `save`
	 * implementation.
	 */
	innerContent?: Array< string | null >;
	/**
	 * Original content of the block before validation fixes.
	 */
	originalContent?: string;
	/**
	 * Validation issues.
	 */
	validationIssues?: Array< { log: Function; args: unknown[] } >;
	/**
	 * Un-processed original copy of block if created through parser.
	 */
	__unstableBlockSource?: RawBlock;
}

/**
 * The raw structure of a block as returned by the parser.
 */
export interface RawBlock {
	/**
	 * Block name.
	 */
	blockName?: string | null;
	/**
	 * Block raw or comment attributes.
	 */
	attrs?: Record< string, unknown >;
	/**
	 * HTML content of the block.
	 */
	innerHTML: string;
	/**
	 * Content without inner blocks.
	 */
	innerContent: Array< string | null >;
	/**
	 * Inner blocks.
	 */
	innerBlocks: RawBlock[];
}

/**
 * Parser options.
 */
export interface ParseOptions {
	/**
	 * If a block is migrated from a deprecated version,
	 * skip logging the migration details.
	 */
	__unstableSkipMigrationLogs?: boolean;
	/**
	 * Whether to skip autop when processing freeform content.
	 */
	__unstableSkipAutop?: boolean;
}

/**
 * An object describing a Block Bindings source.
 */
export interface BlockBindingsSource {
	/**
	 * The unique and machine-readable name.
	 */
	name: string;
	/**
	 * Human-readable label. Optional when it is defined in the server.
	 */
	label?: string;
	/**
	 * Optional array of context needed by the source only in the editor.
	 */
	usesContext?: string[];
	/**
	 * Optional function to get the values from the source.
	 */
	getValues?: Function;
	/**
	 * Optional function to update multiple values connected to the source.
	 */
	setValues?: Function;
	/**
	 * Optional function to determine if the user can edit the value.
	 */
	canUserEditValue?: Function;
	/**
	 * Optional function that returns fields list that will be shown in the UI.
	 */
	getFieldsList?: ( args: {
		select: unknown;
		context: Record< string, unknown >;
	} ) => unknown;
}

/**
 * Block category definition.
 */
export interface BlockCategory {
	/**
	 * Unique category slug.
	 */
	slug: string;
	/**
	 * Category label, for display in user interface.
	 */
	title: string;
}

/**
 * Block collection.
 */
export interface BlockCollection {
	/**
	 * Collection title.
	 */
	title: string;
	/**
	 * Collection icon.
	 */
	icon?: Icon;
}

/**
 * Block style definition.
 */
export interface BlockStyle {
	/**
	 * Unique style name / CSS class.
	 */
	name: string;
	/**
	 * Human-readable label.
	 */
	label?: string;
	/**
	 * Whether this is the default style.
	 */
	isDefault?: boolean;
	/**
	 * Source of the style.
	 */
	source?: string;
}

/**
 * Control type used to indicate axial (column/row) block spacing controls.
 *
 * @see BlockSupports.spacing
 */
export type AxialDirection = 'horizontal' | 'vertical';

/**
 * Control type used to indicate CSS spacing for arbitrary sides.
 *
 * @see BlockSupports.spacing
 */
export type CSSDirection = 'top' | 'right' | 'bottom' | 'left';

/**
 * Control type used to indicate block's alignment.
 *
 * @see BlockSupports.align
 */
export type BlockAlignment = 'left' | 'center' | 'right' | 'wide' | 'full';

/**
 * The controls of a block support shown by default in the block inspector,
 * keyed by feature.
 */
type SupportDefaultControls = Record< string, boolean >;

/**
 * Skips the serialization of a block support's styles to HTML markup: `true`
 * for every feature, or a list of features.
 */
type SupportSkipSerialization = boolean | string[];

/**
 * CSS style properties related to dimensions of BlockSupports.
 *
 * @see BlockSupports.dimensions
 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#dimensions
 */
export type BlockDimensions = {
	/**
	 * Enable aspect ratio control.
	 */
	aspectRatio?: boolean;
	/**
	 * Enable height control.
	 */
	height?: boolean;
	/**
	 * Enable min height control.
	 */
	minHeight?: boolean;
	/**
	 * Enable min width control.
	 */
	minWidth?: boolean;
	/**
	 * Enable width control.
	 */
	width?: boolean;
	/**
	 * The controls shown by default in the block inspector, keyed by feature.
	 */
	__experimentalDefaultControls?: SupportDefaultControls;

	/**
	 * CSS selector to apply the styles to, instead of the block wrapper.
	 */
	__experimentalSelector?: string;
	/**
	 * Whether to skip the serialization to HTML markup: `true` for every
	 * feature, or a list of features.
	 */
	__experimentalSkipSerialization?: SupportSkipSerialization;
};

/**
 * BlockSupports interface to enable CSS style properties related to position.
 *
 * @see BlockSupports.position
 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#position
 */
export type BlockPosition = {
	/**
	 * Enable selecting sticky position.
	 */
	sticky: boolean;
};

/**
 * BlockSupports interface to enable some of the properties related to color.
 *
 * Enables UI color controls in the block editor.
 *
 * @see BlockSupports.color
 */
export interface ColorProps {
	/**
	 * This property adds UI controls which allow the user to apply
	 * a solid background color to a block.
	 *
	 * (default) true
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#color-background
	 */
	background: boolean;

	/**
	 * This property adds UI controls which allow the user to apply
	 * a gradient background to a block.
	 *
	 * (default) false
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#color-gradients
	 */
	gradients: boolean;

	/**
	 * This property adds block controls which allow the user
	 * to set link color in a block, link color is disabled by default.
	 *
	 * (default) false
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#color-link
	 */
	link: boolean;

	/**
	 * This property adds block controls which allow the user
	 * to set text color in a block.
	 *
	 * (default) true
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#color-text
	 */
	text: boolean;

	/**
	 * This property adds block controls which allow the user
	 * to set button color in a block.
	 *
	 * (default) false
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#color-button
	 */
	button?: boolean;

	/**
	 * This property adds block controls which allow the user
	 * to set heading color in a block.
	 *
	 * (default) false
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#color-heading
	 */
	heading?: boolean;

	/**
	 * Whether to enable the contrast checker for the block.
	 *
	 * (default) true
	 */
	enableContrastChecker?: boolean;

	/**
	 * This property adds UI controls which allow to apply a duotone filter
	 * to a block or part of a block.
	 *
	 * (default) undefined
	 *
	 * @deprecated Use `filter.duotone` instead.
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#color-__experimentalduotone
	 */
	__experimentalDuotone?: string;

	/**
	 * The controls shown by default in the block inspector, keyed by feature.
	 */
	__experimentalDefaultControls?: SupportDefaultControls;

	/**
	 * CSS selector to apply the color styles to, instead of the block wrapper.
	 */
	__experimentalSelector?: string;

	/**
	 * Whether to skip the serialization to HTML markup: `true` for every
	 * feature, or a list of features.
	 */
	__experimentalSkipSerialization?: SupportSkipSerialization;
}

/**
 * BlockSupports interface to enable some typography related properties.
 *
 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#typography
 */
export interface TypographyProps {
	/**
	 * This value signals that a block supports the font-size
	 * CSS style property.
	 *
	 * (default) false
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#typography-fontsize
	 */
	fontSize: boolean;

	/**
	 * This value signals that a block supports the line-height
	 * CSS style property.
	 *
	 * (default) false
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#typography-lineheight
	 */
	lineHeight: boolean;

	/**
	 * This value signals that a block supports the text-align
	 * CSS style property.
	 *
	 * (default) false
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#typography-textalign
	 */
	textAlign: boolean | Array< 'left' | 'center' | 'right' >;

	/**
	 * Enable font family control.
	 */
	__experimentalFontFamily?: boolean;

	/**
	 * Enable font style control.
	 */
	__experimentalFontStyle?: boolean;

	/**
	 * Enable font weight control.
	 */
	__experimentalFontWeight?: boolean;

	/**
	 * Enable letter spacing control.
	 */
	__experimentalLetterSpacing?: boolean;

	/**
	 * Enable text decoration control.
	 */
	__experimentalTextDecoration?: boolean;

	/**
	 * Enable text transform control.
	 */
	__experimentalTextTransform?: boolean;

	/**
	 * Enable writing mode control.
	 */
	__experimentalWritingMode?: boolean;

	/**
	 * Enable fit text control, which scales the font size to fit the block.
	 */
	fitText?: boolean;

	/**
	 * Enable text columns control.
	 */
	textColumns?: boolean;

	/**
	 * Enable text indent control.
	 */
	textIndent?: boolean;

	/**
	 * Enable text shadow control.
	 */
	textShadow?: boolean;

	/**
	 * The controls shown by default in the block inspector, keyed by feature.
	 */
	__experimentalDefaultControls?: SupportDefaultControls;

	/**
	 * CSS selector to apply the styles to, instead of the block wrapper.
	 */
	__experimentalSelector?: string;

	/**
	 * Whether to skip the serialization to HTML markup: `true` for every
	 * feature, or a list of features.
	 */
	__experimentalSkipSerialization?: SupportSkipSerialization;
}

/**
 * BlockSupports interface to enable some of the CSS style properties related to spacing.
 *
 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#spacing
 */
export interface SpacingProps {
	/**
	 * Enable block gap control.
	 *
	 * The object form declares the sides the control applies to, and the gap
	 * value to fall back to when neither the theme nor the user has set one.
	 */
	blockGap:
		| boolean
		| AxialDirection[]
		| {
				__experimentalDefault?: string;
				sides?: AxialDirection[];
		  };

	/**
	 * Enable margin control UI for all or specified element directions.
	 *
	 * (default) false
	 */
	margin: boolean | CSSDirection[] | AxialDirection[];

	/**
	 * Enable padding control UI for all or specified element directions.
	 *
	 * (default) false
	 */
	padding: boolean | CSSDirection[] | AxialDirection[];

	/**
	 * CSS units available in the spacing controls.
	 */
	units?: string[];

	/**
	 * The controls shown by default in the block inspector, keyed by feature.
	 */
	__experimentalDefaultControls?: SupportDefaultControls;

	/**
	 * CSS selector to apply the styles to, instead of the block wrapper.
	 */
	__experimentalSelector?: string;

	/**
	 * Whether to skip the serialization to HTML markup: `true` for every
	 * feature, or a list of features.
	 */
	__experimentalSkipSerialization?: SupportSkipSerialization;
}

/**
 * Description of BlockType support for editor features.
 *
 * @see BlockType.supports
 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/
 */
export interface BlockSupports {
	[ key: string ]: unknown;

	/**
	 * This property adds block controls which allow to change block's alignment.
	 *
	 * (default) false
	 */
	align?: boolean | BlockAlignment[];

	/**
	 * Enable wide alignment (depends on `align`).
	 *
	 * (default) true
	 */
	alignWide?: boolean;

	/**
	 * Allows the block to specify which child blocks are allowed.
	 *
	 * (default) false
	 */
	allowedBlocks?: boolean;

	/**
	 * Anchors let you link directly to a specific block on a page.
	 *
	 * (default) false
	 */
	anchor?: boolean;

	/**
	 * Allows the block to specify an ARIA label.
	 *
	 * (default) false
	 */
	ariaLabel?: boolean | { __experimentalSkipSerialization?: boolean };

	/**
	 * This value signals that a block supports background
	 * related properties.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#background
	 */
	background?: {
		/**
		 * Enable background clip control, including clipping to the text.
		 *
		 * (default) false
		 */
		backgroundClip?: boolean;
		/**
		 * Enable background image control.
		 *
		 * (default) false
		 */
		backgroundImage?: boolean;
		/**
		 * Enable background position control.
		 *
		 * (default) false
		 */
		backgroundPosition?: boolean;
		/**
		 * Enable background repeat control.
		 *
		 * (default) false
		 */
		backgroundRepeat?: boolean;
		/**
		 * Enable background size control.
		 *
		 * (default) false
		 */
		backgroundSize?: boolean;
		/**
		 * Enable background gradient control.
		 *
		 * (default) false
		 */
		gradient?: boolean;
		/**
		 * The controls shown by default in the block inspector, keyed by feature.
		 */
		__experimentalDefaultControls?: SupportDefaultControls;
		/**
		 * CSS selector to apply the styles to, instead of the block wrapper.
		 */
		__experimentalSelector?: string;
		/**
		 * Whether to skip the serialization to HTML markup: `true` for every
		 * feature, or a list of features.
		 */
		__experimentalSkipSerialization?: SupportSkipSerialization;
	};

	/**
	 * This value signals that a block supports border related properties.
	 */
	__experimentalBorder?: {
		/**
		 * Enable border color control.
		 */
		color?: boolean;
		/**
		 * Enable border radius control.
		 */
		radius?: boolean;
		/**
		 * Enable border style control.
		 */
		style?: boolean;
		/**
		 * Enable border width control.
		 */
		width?: boolean;
		/**
		 * The controls shown by default in the block inspector, keyed by feature.
		 */
		__experimentalDefaultControls?: SupportDefaultControls;
		/**
		 * CSS selector to apply the styles to, instead of the block wrapper.
		 */
		__experimentalSelector?: string;
		/**
		 * Whether to skip the serialization to HTML markup: `true` for every
		 * feature, or a list of features.
		 */
		__experimentalSkipSerialization?: SupportSkipSerialization;
	};

	/**
	 * By default, Gutenberg adds a class with the form
	 * `.wp-block-your-block-name` to the root element of your saved markup.
	 *
	 * (default) true
	 */
	className?: boolean;

	/**
	 * This value signals that a block supports some of the properties
	 * related to color.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#color
	 */
	color?: Partial< ColorProps >;

	/**
	 * Indicates the block has content that should be preserved
	 * during transforms.
	 *
	 * (default) false
	 */
	contentRole?: boolean;

	/**
	 * This property adds a field to define a custom className for the
	 * block's wrapper.
	 *
	 * (default) true
	 */
	customClassName?: boolean;

	/**
	 * This value signals that a block supports some of the CSS style
	 * properties related to dimensions.
	 *
	 * (default) null
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#dimensions
	 */
	dimensions?: BlockDimensions;

	/**
	 * This value signals that a block supports duotone/filter properties.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#filter
	 */
	filter?: {
		/**
		 * Enable duotone filter control.
		 *
		 * (default) false
		 */
		duotone?: boolean;
	};

	/**
	 * By default, Gutenberg will allow a block's markup to be edited
	 * individually. To disable this behavior, set `html` to `false`.
	 *
	 * (default) true
	 */
	html?: boolean;

	/**
	 * By default, all blocks will appear in the Gutenberg inserter.
	 * To hide a block so that it can only be inserted programmatically,
	 * set to false.
	 *
	 * (default) true
	 */
	inserter?: boolean;

	/**
	 * This value signals that a block supports the Interactivity API.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#interactivity
	 */
	interactivity?:
		| boolean
		| {
				/**
				 * Enable client-side navigation support.
				 *
				 * (default) false
				 */
				clientNavigation?: boolean;
				/**
				 * Enable interactive support.
				 *
				 * (default) false
				 */
				interactive?: boolean;
		  };

	/**
	 * This value signals that a block supports layout controls.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#layout
	 */
	layout?:
		| boolean
		| {
				/**
				 * Default layout configuration.
				 */
				default?: Record< string, unknown >;
				/**
				 * Allow switching between layout types.
				 *
				 * (default) false
				 */
				allowSwitching?: boolean;
				/**
				 * Allow editing layout settings.
				 *
				 * (default) true
				 */
				allowEditing?: boolean;
				/**
				 * Allow inheriting layout from parent.
				 *
				 * (default) true
				 */
				allowInheriting?: boolean;
				/**
				 * Allow sizing on children blocks.
				 *
				 * (default) false
				 */
				allowSizingOnChildren?: boolean;
				/**
				 * Allow vertical alignment.
				 *
				 * (default) true
				 */
				allowVerticalAlignment?: boolean;
				/**
				 * Allow justification.
				 *
				 * (default) true
				 */
				allowJustification?: boolean;
				/**
				 * Allow orientation changes.
				 *
				 * (default) true
				 */
				allowOrientation?: boolean;
				/**
				 * Allow wrapping.
				 *
				 * (default) true
				 */
				allowWrap?: boolean;
				/**
				 * Allow custom content and wide size.
				 *
				 * (default) true
				 */
				allowCustomContentAndWideSize?: boolean;
		  };

	/**
	 * Whether to show the block in the list view.
	 *
	 * (default) false
	 */
	listView?: boolean;

	/**
	 * A block may want to disable the ability to toggle the lock state.
	 *
	 * (default) true
	 */
	lock?: boolean;

	/**
	 * A non-multiple block can be inserted into each post, one time only.
	 *
	 * (default) true
	 */
	multiple?: boolean;

	/**
	 * This value signals that a block supports some of the CSS style
	 * properties related to position.
	 *
	 * (default) null
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#position
	 */
	position?: BlockPosition;

	/**
	 * Whether the block can be renamed by the user.
	 *
	 * (default) true
	 */
	renaming?: boolean;

	/**
	 * By default all blocks can be converted to a reusable block.
	 *
	 * (default) true
	 */
	reusable?: boolean;

	/**
	 * This value signals that a block supports shadow.
	 *
	 * (default) false
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#shadow
	 */
	shadow?: boolean | { __experimentalSkipSerialization?: boolean };

	/**
	 * This value signals that a block supports some of the CSS style
	 * properties related to spacing.
	 *
	 * @see https://developer.wordpress.org/block-editor/reference-guides/block-api/block-supports/#spacing
	 */
	spacing?: Partial< SpacingProps >;

	/**
	 * Whether the block supports splitting when pressing Enter.
	 *
	 * (default) false
	 */
	splitting?: boolean;

	/**
	 * This value signals that a block supports some typography
	 * related properties.
	 */
	typography?: Partial< TypographyProps >;

	/**
	 * This value signals that a block supports CSS transform properties.
	 */
	transform?: {
		/**
		 * Enable the fit content control.
		 */
		fitContent?: boolean;
		/**
		 * Enable rotate control.
		 */
		rotate?: boolean;
		/**
		 * Enable scale control.
		 */
		scale?: boolean;
		/**
		 * Enable translate control.
		 */
		translate?: boolean;
		/**
		 * The controls shown by default in the block inspector, keyed by feature.
		 */
		__experimentalDefaultControls?: SupportDefaultControls;
		/**
		 * Whether to skip the serialization to HTML markup: `true` for every
		 * feature, or a list of features.
		 */
		__experimentalSkipSerialization?: SupportSkipSerialization;
	};

	/**
	 * Whether the block supports the visibility control.
	 *
	 * (default) true
	 */
	visibility?: boolean;

	/**
	 * CSS selector to use instead of the default `.wp-block-<blockname>` selector.
	 */
	__experimentalSelector?: string;
}

/**
 * Describes the `save` component props of a block type.
 */
export interface BlockSaveProps<
	Attributes extends Record< string, unknown > = Record< string, unknown >,
> {
	/**
	 * The generated class name for the block.
	 */
	className: string;
	/**
	 * The block attributes.
	 */
	attributes: Attributes;
}

/**
 * Describes the `edit` component props of a block type.
 */
export interface BlockEditProps<
	Attributes extends Record< string, unknown > = Record< string, unknown >,
> extends BlockSaveProps< Attributes > {
	/**
	 * The block's name.
	 */
	name: string;
	/**
	 * The block's client ID.
	 */
	clientId: string;
	/**
	 * Whether the block is currently selected.
	 */
	isSelected: boolean;
	/**
	 * Function to update the block's attributes.
	 * Accepts an object of partial attributes, or an updater function
	 * that receives the previous attributes and returns partial attributes.
	 */
	setAttributes: (
		attrs:
			| Partial< Attributes >
			| ( ( prevAttrs: Attributes ) => Partial< Attributes > )
	) => void;
	/**
	 * Context values inherited from ancestor blocks.
	 */
	context: Record< string, unknown >;
	/**
	 * Inserts blocks after this block. Undefined when the block is locked
	 * against insertion.
	 */
	insertBlocksAfter?: ( blocks: Block | Block[] ) => void;
	/**
	 * Merges this block with the previous block, or the next block if
	 * `forward` is true. Undefined when the block cannot be removed.
	 */
	mergeBlocks?: ( forward: boolean ) => void;
	/**
	 * Replaces this block, selecting the block at `indexToSelect`.
	 * Undefined when the block cannot be removed.
	 */
	onReplace?: (
		blocks: Block | Block[],
		indexToSelect?: number | null,
		initialPosition?: 0 | -1 | null
	) => void;
	/**
	 * Removes this block. Undefined when the block cannot be removed.
	 */
	onRemove?: () => void;
	/**
	 * Toggles block selection.
	 */
	toggleSelection?: ( isSelectionEnabled?: boolean ) => void;
}

/**
 * Configuration passed to `registerBlockType`.
 */
export type BlockConfiguration<
	Attributes extends Record< string, unknown > = Record< string, unknown >,
> = Partial< Omit< BlockType< Attributes >, 'icon' | 'name' > > &
	Pick< BlockType< Attributes >, 'category' | 'title' | 'name' > & {
		icon?: BlockTypeIcon;
	};

/**
 * Block serialization options.
 */
export interface BlockSerializationOptions {
	/**
	 * Whether to include inner blocks content.
	 */
	isInnerBlocks?: boolean;
}
