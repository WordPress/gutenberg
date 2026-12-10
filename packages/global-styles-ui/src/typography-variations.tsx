import type {
	GlobalStylesConfig,
	StyleVariation,
} from '@wordpress/global-styles-engine';
import TypographyVariationsInternal from './variations/variations-typography';
import { withGlobalStylesProvider } from './with-global-styles-provider';

export interface TypographyVariationsProps {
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
 * Render Typography Variations.
 *
 * @example
 * ```tsx
 * <TypographyVariations
 *   value={userConfig}
 *   baseValue={baseConfig}
 *   onChange={setUserConfig}
 *   title="Typography"
 *   gap={3}
 * />
 * ```
 */
export const TypographyVariations: React.ComponentType< TypographyVariationsProps > =
	withGlobalStylesProvider( TypographyVariationsInternal );
