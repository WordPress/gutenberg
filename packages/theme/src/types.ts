import { type ReactNode } from 'react';
import type { ThemeProviderColorWarning } from './theme-provider-color-warnings.ts';
import type { ContrastLevel } from './color-ramps/lib/contrast-levels.ts';

export type CornerRadiusPreset = 'none' | 'subtle' | 'moderate' | 'pronounced';

export type CursorControl = 'default' | 'pointer';

export interface ThemeProviderSettings {
	/**
	 * Seeds for the generated theme colors. The ramp builder may adjust their
	 * lightness to meet its contrast targets, so generated tokens are not
	 * guaranteed to contain the seeds unchanged.
	 */
	color?: {
		/**
		 * The primary seed color to use for the theme. Accepts a fully opaque
		 * sRGB-parseable string: a hex value (e.g. `#3858e9`), an
		 * `rgb()`/`rgba()` string, or a CSS named color (e.g. `'blue'`).
		 * Non-opaque alpha values, `transparent`, and other CSS color spaces
		 * (e.g. `hsl()`, `oklch()`, `lab()`) are not accepted and throw an
		 * error.
		 *
		 * When omitted, inherits from the parent `ThemeProvider`. If there is
		 * no parent value, the prebuilt default applies. To reset it in a
		 * nested provider, pass `DEFAULT_THEME_SETTINGS.color.primary`.
		 */
		primary?: string;
		/**
		 * The background seed color to use for the theme. Accepts a fully
		 * opaque sRGB-parseable string: a hex value (e.g. `#f8f8f8`), an
		 * `rgb()`/`rgba()` string, or a CSS named color (e.g. `'blue'`).
		 * Non-opaque alpha values, `transparent`, and other CSS color spaces
		 * (e.g. `hsl()`, `oklch()`, `lab()`) are not accepted and throw an
		 * error.
		 *
		 * When omitted, inherits from the parent `ThemeProvider`. If there is
		 * no parent value, the prebuilt default applies. To reset it in a
		 * nested provider, pass `DEFAULT_THEME_SETTINGS.color.background`.
		 */
		background?: string;
	};

	/**
	 * The set of cursor options to apply to the theme.
	 */
	cursor?: {
		/**
		 * The cursor style for interactive controls that are not links
		 * (e.g. buttons, checkboxes, and toggles).
		 *
		 * When omitted, inherits from the parent `ThemeProvider`. If there is
		 * no parent value, the prebuilt default applies (`pointer`). To reset
		 * it in a nested provider, pass `DEFAULT_THEME_SETTINGS.cursor.control`.
		 */
		control?: CursorControl;
	};

	/**
	 * Overall roundness preset for the theme subtree: `none` (square corners),
	 * `subtle`, `moderate`, or `pronounced` (most rounded).
	 *
	 * This scales the individual `--wpds-border-radius-*` token sizes for the
	 * subtree; it sets the overall amount of roundness, not a single token
	 * size.
	 *
	 * When omitted, inherits from the parent `ThemeProvider`. If there is no
	 * parent value, the prebuilt default applies (`subtle`). To reset it in a
	 * nested provider, pass `DEFAULT_THEME_SETTINGS.cornerRadius`.
	 */
	cornerRadius?: CornerRadiusPreset;

	/**
	 * The contrast level of the generated theme colors.
	 *
	 * - `'standard'`: the default colors.
	 * - `'more'`: stronger text, strokes and surface separation. Weak text,
	 *   links and the labels on solid fills reach WCAG AAA (7:1), and body
	 *   text uses pure black or white. Status text and pressed states keep
	 *   their standard colors. This is the level to use for
	 *   `prefers-contrast: more`.
	 * - `'less'`: softer text, strokes and field edges, for people who prefer
	 *   a quieter interface. Weak text and links still meet WCAG AA, focus
	 *   indicators keep at least 3:1, and solid fills and the text on them
	 *   keep their standard contrast.
	 *
	 * Any level other than `'standard'` generates every color ramp at
	 * runtime. Unknown values are treated as `'standard'`.
	 *
	 * When omitted, inherits from the parent `ThemeProvider`. If there is no
	 * parent value, `'standard'` applies.
	 */
	contrast?: ContrastLevel;
}

/**
 * Props for the `ThemeProvider` component.
 *
 * The provider's wrapper element is intentionally not customizable and does
 * not accept props such as `className`, `style`, `as`, `render`, or `ref`.
 */
export interface ThemeProviderProps extends ThemeProviderSettings {
	/**
	 * The children to render.
	 */
	children?: ReactNode;

	/**
	 * Called after the provider calculates its colors. Reports failures from the
	 * generated ramp checks and defined semantic foreground/background pairs. It
	 * does not validate every possible token pairing. Receives an empty array
	 * when all checked targets are met.
	 * The callback may run more than once in development under React Strict Mode.
	 */
	onColorWarnings?: (
		warnings: readonly ThemeProviderColorWarning[]
	) => void;

	/**
	 * When a ThemeProvider is the root provider, it will apply its theming
	 * settings also to the root document element (e.g. the html element).
	 * This is useful, for example, to make sure that the `html` element can
	 * consume the right background color, or that overlays rendered inside a
	 * portal can inherit the correct color scheme.
	 *
	 * Render at most one root provider per document. Multiple root providers
	 * that share the same document are unsupported.
	 *
	 * @default false
	 */
	isRoot?: boolean;
}
