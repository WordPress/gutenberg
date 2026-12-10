import {
	__experimentalGrid as Grid,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import type { StyleVariation } from '@wordpress/global-styles-engine';
import StylesPreviewColors from '../preview-colors';
import { useCurrentMergeThemeStyleVariationsWithUserConfig } from '../hooks';
import { Subtitle } from '../subtitle';
import Variation from './variation';

interface ColorVariationsProps {
	title?: string;
	gap?: number;
	variations?: StyleVariation[];
	showTitles?: boolean;
	disabled?: boolean;
}

const propertiesToFilter = [ 'color' ];

export default function ColorVariations( {
	title,
	gap = 2,
	variations,
	showTitles = false,
	disabled = false,
}: ColorVariationsProps ) {
	const colorVariations = useCurrentMergeThemeStyleVariationsWithUserConfig(
		propertiesToFilter,
		variations
	);

	// Return null if there is only one variation (the default).
	if ( colorVariations?.length <= 1 ) {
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
						showTooltip={ ! showTitles }
						showTitle={ showTitles }
						disabled={ disabled }
					>
						{ () => <StylesPreviewColors /> }
					</Variation>
				) ) }
			</Grid>
		</VStack>
	);
}
