import {
	__experimentalGrid as Grid,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useMemo } from '@wordpress/element';
import type { StyleVariation } from '@wordpress/global-styles-engine';
import StylesPreviewColors from '../preview-colors';
import {
	useCurrentMergeThemeStyleVariationsWithUserConfig,
	useMergeStyleVariationsWithUserConfig,
} from '../hooks';
import { Subtitle } from '../subtitle';
import { filterVariationByProperties } from '../utils';
import Variation from './variation';

interface ColorVariationsProps {
	title?: string;
	gap?: number;
	variations?: StyleVariation[];
}

const propertiesToFilter = [ 'color' ];

/**
 * Shows variations that are already merged with the site's styles.
 *
 * @param props            Component props.
 * @param props.title      The title shown above the variations.
 * @param props.gap        The gap between the variations.
 * @param props.variations The merged variations to show.
 */
function ColorVariationsList( {
	title,
	gap = 2,
	variations,
}: ColorVariationsProps & { variations: StyleVariation[] } ) {
	if ( ! variations.length ) {
		return null;
	}

	return (
		<VStack spacing={ 3 }>
			{ title && <Subtitle level={ 3 }>{ title }</Subtitle> }
			<Grid gap={ gap }>
				{ variations.map( ( variation: any, index: number ) => (
					<Variation
						key={ index }
						variation={ variation }
						isPill
						properties={ propertiesToFilter }
						showTooltip
					>
						{ () => <StylesPreviewColors /> }
					</Variation>
				) ) }
			</Grid>
		</VStack>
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
