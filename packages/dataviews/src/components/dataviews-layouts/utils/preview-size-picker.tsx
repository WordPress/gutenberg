import {
	RangeControl,
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
} from '@wordpress/components';
import { __, _x } from '@wordpress/i18n';
import { useContext } from '@wordpress/element';
import DataViewsContext from '../../dataviews-context';
import { LAYOUT_GRID, LAYOUT_PICKER_GRID } from '../../../constants';
import type { ViewGrid } from '../../../types';

const imageSizes = [
	{
		value: 120,
		breakpoint: 1,
	},
	{
		value: 170,
		breakpoint: 1,
	},
	{
		value: 230,
		breakpoint: 1,
	},
	{
		value: 290,
		breakpoint: 1112, // at minimum image width, 4 images display at this container size
	},
	{
		value: 350,
		breakpoint: 1636, // at minimum image width, 6 images display at this container size
	},
	{
		value: 430,
		breakpoint: 588, // at minimum image width, 2 images display at this container size
	},
];

// The sizes the toggle group offers, which are three of the sizes of the
// slider, each with a name that means the same size in every container:
// the default size is "Medium", the one below it "Small", and the largest
// one "Large". The smallest size and the sizes in between are left to the
// slider.
const getNamedSizes = () => [
	{
		value: 170,
		label: _x( 'Small', 'Preview size option for DataView layout' ),
	},
	{
		value: 230,
		label: _x( 'Medium', 'Preview size option for DataView layout' ),
	},
	{
		value: 430,
		label: _x( 'Large', 'Preview size option for DataView layout' ),
	},
];

export type PreviewSizePickerProps = {
	/**
	 * How the sizes are offered: as a slider, which is how the appearance
	 * settings show them, or as a toggle group of three sizes with a name
	 * each: "Small", "Medium" and "Large".
	 *
	 * @default 'slider'
	 */
	variant?: 'slider' | 'toggle-group';
	/**
	 * Whether the label of the control is left to screen readers.
	 *
	 * @default false
	 */
	hideLabelFromVision?: boolean;
};

/**
 * The control for the size of the previews in a grid. It is part of the
 * appearance settings of a grid, and can also be placed on its own in a free
 * composition, as `DataViews.PreviewSizePicker`.
 *
 * @param props
 * @param props.variant             How the sizes are offered.
 * @param props.hideLabelFromVision Whether the label is left to screen
 *                                  readers.
 */
export default function PreviewSizePicker( {
	variant = 'slider',
	hideLabelFromVision = false,
}: PreviewSizePickerProps ) {
	const context = useContext( DataViewsContext );
	const view = context.view as ViewGrid;

	// Only the grids have previews to size.
	if ( view.type !== LAYOUT_GRID && view.type !== LAYOUT_PICKER_GRID ) {
		return null;
	}

	const breakValues = imageSizes.filter( ( size ) => {
		return context.containerWidth >= size.breakpoint;
	} );

	const layoutPreviewSize = view.layout?.previewSize ?? 230; // Default to the third smallest size if no preview size is set.
	// If the container has resized and the set preview size is no longer available,
	// we reset it to the next smallest size, or the smallest available size.
	const previewSizeToUse =
		breakValues
			.map( ( size, index ) => ( { ...size, index } ) )
			.filter( ( size ) => size.value <= layoutPreviewSize )
			.sort( ( a, b ) => b.value - a.value )[ 0 ]?.index ?? 0;

	const onChangeSize = ( index: number ) => {
		context.onChangeView( {
			...view,
			layout: {
				...view.layout,
				previewSize: breakValues[ index ].value,
			},
		} );
	};

	if ( variant === 'toggle-group' ) {
		return (
			<ToggleGroupControl
				label={ __( 'Preview size' ) }
				hideLabelFromVision={ hideLabelFromVision }
				// Each option is as wide as its name.
				isAdaptiveWidth
				// Where the size in use is not one of the three, set from
				// the slider, no option is selected.
				value={ breakValues[ previewSizeToUse ]?.value }
				onChange={ ( value ) =>
					onChangeSize(
						breakValues.findIndex(
							( size ) => size.value === Number( value )
						)
					)
				}
			>
				{ /* A size is offered where the container has room for it. */ }
				{ getNamedSizes()
					.filter( ( { value } ) =>
						breakValues.some( ( size ) => size.value === value )
					)
					.map( ( { value, label } ) => (
						<ToggleGroupControlOption
							key={ value }
							value={ value }
							label={ label }
						/>
					) ) }
			</ToggleGroupControl>
		);
	}

	const marks = breakValues.map( ( size, index ) => {
		return {
			value: index,
		};
	} );

	return (
		<RangeControl
			showTooltip={ false }
			label={ __( 'Preview size' ) }
			hideLabelFromVision={ hideLabelFromVision }
			value={ previewSizeToUse }
			min={ 0 }
			max={ breakValues.length - 1 }
			withInputField={ false }
			onChange={ ( value = 0 ) => onChangeSize( value ) }
			step={ 1 }
			marks={ marks }
		/>
	);
}
