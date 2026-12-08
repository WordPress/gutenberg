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

// The names of the sizes the toggle group offers, from the second smallest:
// the smallest size is left to the slider. A size is named after its place
// among the sizes the container has room for. The three smallest always are,
// so "Small" and "Medium" keep their names and the default size is always
// "Medium". From "Large" on, a name is the next size that changes the number
// of columns.
const getSizeNames = () => [
	_x( 'Small', 'Preview size option for DataView layout' ),
	_x( 'Medium', 'Preview size option for DataView layout' ),
	_x( 'Large', 'Preview size option for DataView layout' ),
	_x( 'Extra large', 'Preview size option for DataView layout' ),
	_x( 'Extra extra large', 'Preview size option for DataView layout' ),
];

export type PreviewSizePickerProps = {
	/**
	 * How the sizes are offered: as a slider, which is how the appearance
	 * settings show them, or as a toggle group with a name for each size,
	 * which leaves out the smallest one.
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
		const sizeNames = getSizeNames();
		return (
			<ToggleGroupControl
				label={ __( 'Preview size' ) }
				hideLabelFromVision={ hideLabelFromVision }
				// Each option is as wide as its name, so the long names
				// stay on one line.
				isAdaptiveWidth
				value={ previewSizeToUse }
				onChange={ ( value ) => onChangeSize( Number( value ) ) }
			>
				{ /* Without the smallest size. Where that is the size in
				use, set from the slider, no option is selected. */ }
				{ breakValues.slice( 1 ).map( ( size, index ) => (
					<ToggleGroupControlOption
						key={ size.value }
						value={ index + 1 }
						label={ sizeNames[ index ] }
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
