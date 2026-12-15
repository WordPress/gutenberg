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
	 * Called with the variation the person picked, after `onChange` runs.
	 * `onChange` only receives the resulting styles.
	 */
	onSelect?: ( variation: StyleVariation ) => void;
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
 *   onSelect={( variation ) => console.log( variation.title )}
 *   title="Palettes"
 *   gap={3}
 * />
 * ```
 */
export const ColorVariations: React.ComponentType< ColorVariationsProps > =
	withGlobalStylesProvider( ColorVariationsInternal );
