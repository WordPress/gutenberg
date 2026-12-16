import {
	__experimentalGrid as Grid,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useContext, useMemo, useState } from '@wordpress/element';
import {
	areGlobalStylesEqual,
	type StyleVariation,
} from '@wordpress/global-styles-engine';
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
} from '../utils';
import Variation from './variation';

interface ColorVariationsProps {
	title?: string;
	gap?: number;
	variations?: StyleVariation[];
	showCurrent?: boolean;
}

const propertiesToFilter = [ 'color' ];

/**
 * Shows variations that are already merged with the site's styles. With
 * `showCurrent`, the one with the site's colors comes first, or else a Current
 * card does.
 *
 * @param props             Component props.
 * @param props.title       The title shown above the variations.
 * @param props.gap         The gap between the variations.
 * @param props.variations  The merged variations to show.
 * @param props.showCurrent Whether to show the site's colors first, as Current.
 */
function ColorVariationsList( {
	title,
	gap = 2,
	variations,
	showCurrent = false,
}: ColorVariationsProps & { variations: StyleVariation[] } ) {
	const { user } = useContext( GlobalStylesContext );

	// The site's colors when the picker opens. Picks don't change them, so the
	// order and the Current label stay where they are.
	const [ currentColors ] = useState( () =>
		filterObjectByProperties( user, propertiesToFilter )
	);

	const currentColorsVariations = useMemo(
		() => [
			filterVariationByProperties(
				{ title: __( 'Current' ), ...currentColors },
				propertiesToFilter
			),
		],
		[ currentColors ]
	);
	const [ currentColorsVariation ] = useMergeStyleVariationsWithUserConfig(
		currentColorsVariations,
		propertiesToFilter
	);

	const options = useMemo( () => {
		const allOptions = variations.map( ( variation ) => ( {
			variation,
			isCurrent: false,
		} ) );

		if ( ! showCurrent ) {
			return allOptions;
		}

		const currentIndex = variations.findIndex( ( variation ) =>
			areGlobalStylesEqual(
				filterObjectByProperties( variation, propertiesToFilter ),
				currentColors
			)
		);

		// No option has the site's colors, so offer them as they are.
		if ( currentIndex === -1 ) {
			return [
				{ variation: currentColorsVariation, isCurrent: false },
				...allOptions,
			];
		}

		return [
			{ ...allOptions[ currentIndex ], isCurrent: true },
			...allOptions.filter( ( _, index ) => index !== currentIndex ),
		];
	}, [ variations, showCurrent, currentColors, currentColorsVariation ] );

	if ( ! variations.length ) {
		return null;
	}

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
