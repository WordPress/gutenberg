import { useContext, useMemo } from '@wordpress/element';
import {
	getValueFromVariable,
	type Color,
} from '@wordpress/global-styles-engine';
import { useViewportMatch } from '@wordpress/compose';
import {
	__experimentalPaletteEdit as PaletteEdit,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { GlobalStylesContext } from './context';
import { useSetting } from './hooks';
import ColorVariations from './variations/variations-color';

const mobilePopoverProps = { placement: 'bottom-start' as const, offset: 8 };

interface ColorPalettePanelProps {
	name?: string;
}

export default function ColorPalettePanel( { name }: ColorPalettePanelProps ) {
	const [ themeColors, setThemeColors ] = useSetting< Color[] >(
		'color.palette.theme',
		name
	);
	const [ baseThemeColors ] = useSetting< Color[] >(
		'color.palette.theme',
		name,
		'base'
	);
	const [ defaultColors, setDefaultColors ] = useSetting< Color[] >(
		'color.palette.default',
		name
	);
	const [ baseDefaultColors ] = useSetting< Color[] >(
		'color.palette.default',
		name,
		'base'
	);
	const [ customColors, setCustomColors ] = useSetting< Color[] >(
		'color.palette.custom',
		name
	);

	const [ defaultPaletteEnabled ] = useSetting< boolean >(
		'color.defaultPalette',
		name
	);

	const { merged } = useContext( GlobalStylesContext );
	const resolvedThemeColors = useMemo(
		() =>
			themeColors?.map( ( preset ) => {
				let color: unknown;
				try {
					color = getValueFromVariable( merged, name, preset.color );
				} catch ( error ) {
					// A circular reference can overflow the resolver's stack.
					// Keep the other colors editable.
					if ( error instanceof RangeError ) {
						return preset;
					}
					throw error;
				}
				return typeof color === 'string' && color !== preset.color
					? { ...preset, color }
					: preset;
			} ),
		[ merged, name, themeColors ]
	);

	const isMobileViewport = useViewportMatch( 'small', '<' );
	const popoverProps = isMobileViewport ? mobilePopoverProps : undefined;

	return (
		<VStack className="global-styles-ui-color-palette-panel" spacing={ 8 }>
			{ !! themeColors?.length && (
				<PaletteEdit
					canReset={ themeColors !== baseThemeColors }
					canOnlyChangeValues
					colors={ resolvedThemeColors }
					onChange={ ( colors ) => {
						// Only values can change here. Keep the original variable
						// for each unchanged entry, even when two resolve alike.
						setThemeColors(
							colors?.map( ( preset, index ) =>
								preset.color ===
								resolvedThemeColors?.[ index ].color
									? themeColors[ index ]
									: preset
							)
						);
					} }
					paletteLabel={ __( 'Theme' ) }
					paletteLabelHeadingLevel={ 3 }
					popoverProps={ popoverProps }
				/>
			) }
			{ !! defaultColors &&
				!! defaultColors.length &&
				!! defaultPaletteEnabled && (
					<PaletteEdit
						canReset={ defaultColors !== baseDefaultColors }
						canOnlyChangeValues
						colors={ defaultColors }
						onChange={ setDefaultColors }
						paletteLabel={ __( 'Default' ) }
						paletteLabelHeadingLevel={ 3 }
						popoverProps={ popoverProps }
					/>
				) }
			<PaletteEdit
				colors={ customColors }
				onChange={ setCustomColors }
				paletteLabel={ __( 'Custom' ) }
				paletteLabelHeadingLevel={ 3 }
				slugPrefix="custom-"
				popoverProps={ popoverProps }
			/>
			<ColorVariations title={ __( 'Palettes' ) } />
		</VStack>
	);
}
