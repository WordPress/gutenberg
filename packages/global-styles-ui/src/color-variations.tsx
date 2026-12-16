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
	 * Variations to offer instead of the default and the active theme's.
	 * Only these are shown, and choosing one applies only its colors. A
	 * variation with no colors is left out. Give each one a title, which
	 * labels its card.
	 */
	variations?: StyleVariation[];
	/**
	 * Whether to show the site's colors first. An option that has them moves
	 * to the front and adds "Current" to its title; when none has them, a
	 * Current card comes first. The order is set when the picker opens and
	 * stays the same after a pick. Defaults to false.
	 */
	showCurrent?: boolean;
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
