import {
	__experimentalGrid as Grid,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useContext, useMemo, useState } from '@wordpress/element';
import type { StyleVariation } from '@wordpress/global-styles-engine';
import { __ } from '@wordpress/i18n';
import StylesPreviewColors from '../preview-colors';
import { GlobalStylesContext } from '../context';
import {
	useCurrentMergeThemeStyleVariationsWithUserConfig,
	useMergeStyleVariationsWithUserConfig,
} from '../hooks';
import { Subtitle } from '../subtitle';
import {
	filterObjectByProperties,
	filterVariationByProperties,
	putCurrentVariationFirst,
} from '../utils';
import Variation from './variation';

interface ColorVariationsProps {
	title?: string;
	gap?: number;
	variations?: StyleVariation[];
	showCurrent?: boolean;
}

const propertiesToFilter = [ 'color' ];

interface ColorVariationOption {
	variation: StyleVariation;
	isCurrent: boolean;
}

/**
 * Draws a card for each option.
 *
 * @param props         Component props.
 * @param props.title   The title shown above the variations.
 * @param props.gap     The gap between the variations.
 * @param props.options The variations to draw, each with whether it is current.
 */
function ColorVariationsGrid( {
	title,
	gap = 2,
	options,
}: Pick< ColorVariationsProps, 'title' | 'gap' > & {
	options: ColorVariationOption[];
} ) {
	return (
		<VStack spacing={ 3 }>
			{ title && <Subtitle level={ 3 }>{ title }</Subtitle> }
			<Grid gap={ gap }>
				{ options.map( ( { variation, isCurrent }, index ) => (
					<Variation
						key={ index }
						variation={ variation }
						isPill
						properties={ propertiesToFilter }
						showTooltip
						isCurrent={ isCurrent }
					>
						{ () => <StylesPreviewColors /> }
					</Variation>
				) ) }
			</Grid>
		</VStack>
	);
}

/**
 * Shows the site's colors first: the variation that has them, marked Current,
 * or else a Current card that holds them.
 *
 * @param props            Component props.
 * @param props.variations The merged variations to show.
 */
function CurrentFirstColorVariations( {
	variations,
	...props
}: ColorVariationsProps & { variations: StyleVariation[] } ) {
	const { user } = useContext( GlobalStylesContext );

	// The site's colors when the picker opens. Picks don't change them, so the
	// order and the Current label stay where they are.
	const [ currentColorsVariations ] = useState( () => [
		filterVariationByProperties(
			{
				title: __( 'Current' ),
				...filterObjectByProperties( user, propertiesToFilter ),
			},
			propertiesToFilter
		),
	] );
	const [ currentVariation ] = useMergeStyleVariationsWithUserConfig(
		currentColorsVariations,
		propertiesToFilter
	);

	const options = useMemo(
		() =>
			putCurrentVariationFirst(
				variations,
				currentVariation,
				propertiesToFilter
			),
		[ variations, currentVariation ]
	);

	return <ColorVariationsGrid { ...props } options={ options } />;
}

/**
 * Shows variations that are already merged with the site's styles, with the
 * site's colors first when `showCurrent` is on.
 *
 * @param props             Component props.
 * @param props.variations  The merged variations to show.
 * @param props.showCurrent Whether to show the site's colors first, as Current.
 */
function ColorVariationsList( {
	variations,
	showCurrent = false,
	...props
}: ColorVariationsProps & { variations: StyleVariation[] } ) {
	if ( ! variations.length ) {
		return null;
	}

	if ( showCurrent ) {
		return (
			<CurrentFirstColorVariations
				{ ...props }
				variations={ variations }
			/>
		);
	}

	return (
		<ColorVariationsGrid
			{ ...props }
			options={ variations.map( ( variation ) => ( {
				variation,
				isCurrent: false,
			} ) ) }
		/>
	);
}

/**
 * Shows the given variations. Choosing one applies only its colors, and keeps
 * the rest of the site's styles.
 *
 * @param props            Component props.
 * @param props.variations The variations to show.
 */
function GivenColorVariations( {
	variations,
	...props
}: ColorVariationsProps & { variations: StyleVariation[] } ) {
	// Keep only each variation's colors, so choosing one leaves the rest of
	// the site's styles alone. Leave out a variation with no colors.
	const colorOnlyVariations = useMemo(
		() =>
			variations
				.map( ( variation ) =>
					filterVariationByProperties( variation, propertiesToFilter )
				)
				.filter(
					( { settings, styles } ) =>
						Object.keys( settings ?? {} ).length ||
						Object.keys( styles ?? {} ).length
				),
		[ variations ]
	);

	const colorVariations = useMergeStyleVariationsWithUserConfig(
		colorOnlyVariations,
		propertiesToFilter
	);

	return <ColorVariationsList { ...props } variations={ colorVariations } />;
}

/**
 * Shows the default colors and the active theme's color variations.
 *
 * @param props Component props.
 */
function ThemeColorVariations( props: ColorVariationsProps ) {
	const variations =
		useCurrentMergeThemeStyleVariationsWithUserConfig( propertiesToFilter );

	// Return null if there is only one variation (the default).
	if ( variations?.length <= 1 ) {
		return null;
	}

	return <ColorVariationsList { ...props } variations={ variations } />;
}

export default function ColorVariations( {
	variations,
	...props
}: ColorVariationsProps ) {
	if ( variations ) {
		return <GivenColorVariations { ...props } variations={ variations } />;
	}

	return <ThemeColorVariations { ...props } />;
}
