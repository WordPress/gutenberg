import {
	__experimentalGrid as Grid,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useContext, useMemo } from '@wordpress/element';
import {
	mergeGlobalStyles,
	type StyleVariation,
} from '@wordpress/global-styles-engine';
import StylesPreviewColors from '../preview-colors';
import { GlobalStylesContext } from '../context';
import { useCurrentMergeThemeStyleVariationsWithUserConfig } from '../hooks';
import { Subtitle } from '../subtitle';
import { filterObjectByProperties, removePropertiesFromObject } from '../utils';
import Variation from './variation';

interface ColorVariationsProps {
	title?: string;
	gap?: number;
	variations?: StyleVariation[];
}

const propertiesToFilter = [ 'color' ];

/**
 * Shows the given variations. Choosing one applies only its colors, and keeps
 * the rest of the site's styles.
 *
 * @param props            Component props.
 * @param props.title      The title shown above the variations.
 * @param props.gap        The gap between the variations.
 * @param props.variations The variations to show.
 */
function ColorVariationsPicker( {
	title,
	gap = 2,
	variations,
}: ColorVariationsProps & { variations: StyleVariation[] } ) {
	const { user } = useContext( GlobalStylesContext );

	const colorVariations = useMemo( () => {
		const userWithoutColors = removePropertiesFromObject(
			structuredClone( user ),
			propertiesToFilter
		);

		return variations.map(
			( { title: variationTitle, description, ...rest } ) =>
				mergeGlobalStyles( userWithoutColors, {
					title: variationTitle,
					...( description && { description } ),
					...filterObjectByProperties( rest, propertiesToFilter ),
				} )
		);
	}, [ user, variations ] );

	if ( ! colorVariations.length ) {
		return null;
	}

	return (
		<VStack spacing={ 3 }>
			{ title && <Subtitle level={ 3 }>{ title }</Subtitle> }
			<Grid gap={ gap }>
				{ colorVariations.map( ( variation: any, index: number ) => (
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

	return <ColorVariationsPicker { ...props } variations={ variations } />;
}

export default function ColorVariations( {
	variations,
	...props
}: ColorVariationsProps ) {
	if ( variations ) {
		return <ColorVariationsPicker { ...props } variations={ variations } />;
	}

	return <ThemeColorVariations { ...props } />;
}
