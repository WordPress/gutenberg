import { _x } from '@wordpress/i18n';
import {
	privateApis as blockEditorPrivateApis,
	useSettings,
} from '@wordpress/block-editor';
import { unlock } from '../lock-unlock';

const { DimensionsTool } = unlock( blockEditorPrivateApis );

/** The cover is square unless another ratio is chosen. */
export const DEFAULT_COVER_ASPECT_RATIO = '1';

interface AspectRatioPreset {
	name: string;
	ratio: string;
}

interface CoverAspectRatioControlProps {
	clientId: string;
	value?: string;
	onChange: ( value?: string ) => void;
}

/**
 * Lists the aspect ratio presets for the cover. The control's "Original"
 * option is left out: like a reset, it clears the value, which would show the
 * default square rather than the image's own shape.
 *
 * @return The aspect ratio options.
 */
function useCoverAspectRatioOptions() {
	const [ defaultRatios, themeRatios, showDefaultRatios ] = useSettings(
		'dimensions.aspectRatios.default',
		'dimensions.aspectRatios.theme',
		'dimensions.defaultAspectRatios'
	) as [
		AspectRatioPreset[] | undefined,
		AspectRatioPreset[] | undefined,
		boolean | undefined,
	];

	const presets = [
		...( showDefaultRatios ? ( defaultRatios ?? [] ) : [] ),
		...( themeRatios ?? [] ),
	]
		// Square always comes first, so the default is always listed.
		.filter( ( { ratio } ) => ratio !== DEFAULT_COVER_ASPECT_RATIO )
		.map( ( { name, ratio } ) => ( { label: name, value: ratio } ) );

	return [
		{
			label: _x( 'Square', 'Aspect ratio option for dimensions control' ),
			value: DEFAULT_COVER_ASPECT_RATIO,
		},
		...presets,
		{
			label: _x( 'Custom', 'Aspect ratio option for dimensions control' ),
			value: 'custom',
			disabled: true,
			hidden: true,
		},
	];
}

/**
 * Renders the aspect ratio control for the Audio block's cover image.
 *
 * @param props          React props.
 * @param props.clientId The block's client ID, which the Dimensions panel uses.
 * @param props.value    The cover's aspect ratio, or `undefined` for square.
 * @param props.onChange Callback with the new aspect ratio, or `undefined` for square.
 *
 * @return React element.
 */
export default function CoverAspectRatioControl( {
	clientId,
	value,
	onChange,
}: CoverAspectRatioControlProps ) {
	const options = useCoverAspectRatioOptions();

	return (
		<DimensionsTool
			panelId={ clientId }
			value={ { aspectRatio: value ?? DEFAULT_COVER_ASPECT_RATIO } }
			onChange={ ( { aspectRatio }: { aspectRatio?: string } ) =>
				// Square is the default, so it isn't saved.
				onChange(
					aspectRatio && aspectRatio !== DEFAULT_COVER_ASPECT_RATIO
						? aspectRatio
						: undefined
				)
			}
			aspectRatioOptions={ options }
			defaultAspectRatio={ DEFAULT_COVER_ASPECT_RATIO }
			tools={ [ 'aspectRatio' ] }
		/>
	);
}
