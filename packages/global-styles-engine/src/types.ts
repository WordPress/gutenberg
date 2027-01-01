// =============================================================================
// CORE PRIMITIVE TYPES
// =============================================================================

/**
 * Value that can be resolved from various sources (direct value, reference, or URL)
 */
export type UnresolvedValue =
	string | number | { ref: string } | { url: string } | undefined | null;

/**
 * Origin of a preset (theme, user customizations, or WordPress defaults)
 */
export type PresetOrigin = 'theme' | 'custom' | 'default';

/**
 * Common properties for all preset types
 */
export interface BasePreset {
	name: string;
	slug: string;
}

// =============================================================================
// COLOR SYSTEM TYPES
// =============================================================================

/**
 * Color preset definition
 */
export interface Color extends BasePreset {
	color: string;
}

/**
 * Gradient preset definition
 */
export interface Gradient extends BasePreset {
	gradient: string;
}

/**
 * Duotone filter preset definition
 */
export interface Duotone extends BasePreset {
	colors: string[];
}

/**
 * Palette collection for a specific origin (theme, custom, default)
 */
export interface Palette {
	name: string;
	slug: PresetOrigin;
	colors?: Color[];
	gradients?: Gradient[];
	duotones?: Duotone[];
}

/**
 * Multi-origin palette structure used by StyleBook
 */
export interface MultiOriginPalettes {
	colors?: Palette[];
	gradients?: Palette[];
	duotones?: Palette[];
	disableCustomColors?: boolean;
	disableCustomGradients?: boolean;
	hasColorsOrGradients?: boolean;
}

/**
 * Background style properties
 */
export interface BackgroundStyle {
	backgroundColor?: UnresolvedValue;
	backgroundImage?:
		| {
				url: string;
				id?: number;
		  }
		| UnresolvedValue;
	backgroundSize?: UnresolvedValue;
	backgroundPosition?: UnresolvedValue;
	backgroundRepeat?: UnresolvedValue;
	backgroundAttachment?: UnresolvedValue;
	backgroundBlendMode?: UnresolvedValue;
	backgroundOpacity?: UnresolvedValue;
}

// =============================================================================
// TYPOGRAPHY SYSTEM TYPES
// =============================================================================

/**
 * Fluid typography settings for responsive font sizes
 */
export interface FluidTypographyConfig {
	min?: string;
	max?: string;
}

/**
 * Typography preset (font size) definition
 */
export interface TypographyPreset extends BasePreset {
	size: string | number | null;
	previewFontSize?: string;
	fluid?: boolean | FluidTypographyConfig;
}

/**
 * Font size preset definition (alias for TypographyPreset for clarity)
 */
export interface FontSizePreset extends TypographyPreset {}

/**
 * Convenience type alias for font size data
 */
export type FontSize = FontSizePreset;

/**
 * Font face definition as found in theme.json
 */
export interface FontFace {
	fontFamily: string;
	fontWeight?: string | number;
	fontStyle?: string;
	fontStretch?: string;
	fontDisplay?: string;
	src?: string | string[];
}

/**
 * Font family preset definition as found in theme.json
 */
export interface FontFamilyPreset extends BasePreset {
	fontFamily: string;
	fontFace?: FontFace[];
}

/**
 * Global fluid typography settings
 */
export interface FluidTypographySettings {
	maxViewportWidth?: string;
	minFontSize?: string;
	minViewportWidth?: string;
}

/**
 * Typography settings collection
 */
export interface TextShadowPreset extends BasePreset {
	textShadow: string;
}

export interface TypographySettings {
	customFontSize?: boolean;
	lineHeight?: boolean;
	fluid?: boolean | FluidTypographySettings;
	fontSizes?: TypographyPreset[] | Record< string, TypographyPreset[] >;
	fontFamilies?: Record< string, FontFamilyPreset[] >;
	defaultFontSizes?: boolean;
	textShadow?: boolean;
	textShadowPresets?:
		TextShadowPreset[] | Record< string, TextShadowPreset[] >;
	defaultTextShadowPresets?: boolean;
}

// =============================================================================
// LAYOUT SYSTEM TYPES
// =============================================================================

/**
 * Layout constraint settings
 */
export interface LayoutSettings {
	/** `false` when the block does not support the control. */
	wideSize?: string | false;
	/** `false` when the block does not support the control. */
	contentSize?: string | false;
}

/**
 * Size preset definition, such as a spacing or border radius size
 */
export interface SizePreset extends BasePreset {
	size: string;
}

/**
 * Fluid spacing settings for responsive spacing sizes
 */
export interface FluidSpacingConfig {
	min?: string;
	max?: string;
}

/**
 * Global fluid spacing settings
 */
export interface FluidSpacingSettings {
	maxViewportWidth?: string;
	minViewportWidth?: string;
}

/**
 * Spacing size preset definition as found in theme.json
 */
export interface SpacingSizePreset extends BasePreset {
	size: string | number | null;
	fluid?: boolean | FluidSpacingConfig;
}

/**
 * Spacing settings
 */
export interface SpacingSettings {
	/** Whether padding is enabled, or the sides a block supports. */
	padding?:
		| boolean
		| string[]
		| { sides?: string[] }
		| string
		| Record< string, string >;
	/** Whether margin is enabled, or the sides a block supports. */
	margin?:
		| boolean
		| string[]
		| { sides?: string[] }
		| string
		| Record< string, string >;
	/** Whether block gap is enabled; `null` also disables layout styles. */
	blockGap?: boolean | null | string[] | { sides?: string[] } | string;
	units?: string[];
	fluid?: boolean | FluidSpacingSettings;
	spacingSizes?: SpacingSizePreset[] | Record< string, SpacingSizePreset[] >;
	defaultSpacingSizes?: boolean;
}

/**
 * Border settings
 */
export interface BorderSettings {
	color?: boolean;
	radius?: boolean;
	style?: boolean;
	width?: boolean;
	radiusSizes?: SizePreset[] | Record< string, SizePreset[] >;
}

/**
 * Aspect ratio preset definition
 */
export interface AspectRatioPreset extends BasePreset {
	ratio: string;
}

/**
 * Dimensions settings
 */
export interface DimensionsSettings {
	aspectRatio?: boolean;
	defaultAspectRatios?: boolean;
	aspectRatios?: AspectRatioPreset[] | Record< string, AspectRatioPreset[] >;
	height?: boolean;
	minHeight?: boolean;
	minWidth?: boolean;
	width?: boolean;
}

// =============================================================================
// GLOBAL STYLES STRUCTURE TYPES
// =============================================================================

/**
 * Global styles settings node
 */
export interface GlobalStylesSettings {
	useRootPaddingAwareAlignments?: boolean;
	viewport?: {
		mobile?: string;
		tablet?: string;
	};
	typography?: TypographySettings;
	layout?: LayoutSettings;
	spacing?: SpacingSettings;
	border?: BorderSettings;
	dimensions?: DimensionsSettings;
	color?: {
		palette?:
			| Color[]
			| {
					theme?: Color[];
					custom?: Color[];
					default?: Color[];
			  };
		gradients?: {
			theme?: Gradient[];
			custom?: Gradient[];
			default?: Gradient[];
		};
		duotone?: {
			theme?: Duotone[];
			custom?: Duotone[];
			default?: Duotone[];
		};
		link?: boolean;
		custom?: boolean;
		customGradient?: boolean;
		customDuotone?: boolean;
		defaultPalette?: boolean;
		defaultGradients?: boolean;
		defaultDuotone?: boolean;
	};
	custom?: Record<
		string,
		string | number | Record< string, string | number >
	>;
	blocks?: Record< string, Omit< GlobalStylesSettings, 'blocks' > >;
}

/**
 * Global styles values node
 */
export interface GlobalStylesStyles {
	color?: {
		background?: UnresolvedValue;
		text?: UnresolvedValue;
		gradient?: UnresolvedValue;
	};
	typography?: {
		fontFamily?: UnresolvedValue;
		fontSize?: UnresolvedValue;
		fontWeight?: UnresolvedValue;
		lineHeight?: UnresolvedValue;
		letterSpacing?: UnresolvedValue;
		textTransform?: UnresolvedValue;
		textIndent?: UnresolvedValue;
	};
	spacing?: {
		padding?: UnresolvedValue | Record< string, UnresolvedValue >;
		margin?: UnresolvedValue | Record< string, UnresolvedValue >;
		blockGap?: string | { top: string; left: string };
	};
	background?: BackgroundStyle;
	border?: {
		color?: UnresolvedValue;
		width?: UnresolvedValue;
		style?: UnresolvedValue;
		radius?:
			| UnresolvedValue
			| {
					topLeft?: UnresolvedValue;
					topRight?: UnresolvedValue;
					bottomRight?: UnresolvedValue;
					bottomLeft?: UnresolvedValue;
			  };
		top?: {
			color?: UnresolvedValue;
			width?: UnresolvedValue;
			style?: UnresolvedValue;
		};
		right?: {
			color?: UnresolvedValue;
			width?: UnresolvedValue;
			style?: UnresolvedValue;
		};
		bottom?: {
			color?: UnresolvedValue;
			width?: UnresolvedValue;
			style?: UnresolvedValue;
		};
		left?: {
			color?: UnresolvedValue;
			width?: UnresolvedValue;
			style?: UnresolvedValue;
		};
	};
	filter?: {
		duotone?: UnresolvedValue;
		opacity?: UnresolvedValue;
	};
	dimensions?: {
		width?: UnresolvedValue;
		height?: UnresolvedValue;
		minWidth?: UnresolvedValue;
		minHeight?: UnresolvedValue;
		maxWidth?: UnresolvedValue;
		maxHeight?: UnresolvedValue;
	};
	elements?: Record<
		string,
		Omit< GlobalStylesStyles, 'blocks' | 'elements' | 'variations' > & {
			':hover'?: Omit<
				GlobalStylesStyles,
				'blocks' | 'elements' | 'variations'
			>;
		}
	>;
	blocks?: Record<
		string,
		Omit< GlobalStylesStyles, 'blocks' > & {
			':hover'?: Omit< GlobalStylesStyles, 'blocks' >;
		}
	>;
	variations?: Record< string, Omit< GlobalStylesStyles, 'blocks' > >;
	css?: string;
}

/**
 * Complete global styles configuration
 */
export interface GlobalStylesConfig {
	version?: number;
	settings?: GlobalStylesSettings;
	styles?: GlobalStylesStyles;
	_links?: {
		[ 'wp:theme-file' ]?: ThemeFileLink[];
		[ 'wp:action-edit-css' ]?: Array< { href: string } >;
	};
}

/**
 * Style variation (extends GlobalStylesConfig with metadata)
 */
export interface StyleVariation extends GlobalStylesConfig {
	title?: string;
	description?: string;
}

/**
 * WordPress theme file link
 */
export interface ThemeFileLink {
	name: string;
	href: string;
	target?: string;
}

// =============================================================================
// UTILITY TYPES
// =============================================================================

/**
 * Deep partial type for global styles merging
 */
export type DeepPartial< T > = {
	[ P in keyof T ]?: T[ P ] extends object ? DeepPartial< T[ P ] > : T[ P ];
};

/**
 * CSS selector string
 */
export type CSSSelector = string;

/**
 * CSS property value
 */
export type CSSValue = string | number | undefined;

/**
 * CSS rules object
 */
export type CSSRules = Record< string, CSSValue >;
