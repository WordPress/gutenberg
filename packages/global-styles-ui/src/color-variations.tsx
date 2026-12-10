import type {
	GlobalStylesConfig,
	StyleVariation,
} from '@wordpress/global-styles-engine';
import ColorVariationsInternal from './variations/variations-color';
import { withGlobalStylesProvider } from './with-global-styles-provider';

export interface ColorVariationsProps {
	value: GlobalStylesConfig;
	baseValue: GlobalStylesConfig;
	onChange: ( config: GlobalStylesConfig ) => void;
	title?: string;
	gap?: number;
	/**
	 * Variations to choose from instead of the active theme's. When given,
	 * the theme's variations are not fetched.
	 */
	variations?: StyleVariation[];
	/**
	 * Whether to show each variation's title under its preview, rather than
	 * only in a tooltip.
	 */
	showTitles?: boolean;
	/**
	 * Whether the variations are shown without being selectable, for example
	 * when the choice they offer is no longer current.
	 */
	disabled?: boolean;
}

/**
 * Render Global Styles Color Variations.
 *
 * @example
 * ```tsx
 * <ColorVariations
 *   value={userConfig}
 *   baseValue={baseConfig}
 *   onChange={setUserConfig}
 *   title="Palettes"
 *   gap={3}
 * />
 * ```
 */
export const ColorVariations: React.ComponentType< ColorVariationsProps > =
	withGlobalStylesProvider( ColorVariationsInternal );
