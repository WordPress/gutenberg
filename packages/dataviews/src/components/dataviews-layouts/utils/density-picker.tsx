import {
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
} from '@wordpress/components';
import { __, _x } from '@wordpress/i18n';
import { useContext } from '@wordpress/element';
import DataViewsContext from '../../dataviews-context';
import { useViewDensity } from '../../../hooks/use-view-density';
import type { Density } from '../../../types';

export default function DensityPicker() {
	const { view, onChangeView } = useContext( DataViewsContext );
	const density = useViewDensity();
	return (
		<ToggleGroupControl
			label={ __( 'Density' ) }
			value={ density }
			onChange={ ( value ) => {
				onChangeView( {
					...view,
					density: value as Density,
				} );
			} }
			isBlock
		>
			<ToggleGroupControlOption
				key="comfortable"
				value="comfortable"
				label={ _x(
					'Comfortable',
					'Density option for DataView layout'
				) }
			/>
			<ToggleGroupControlOption
				key="balanced"
				value="balanced"
				label={ _x( 'Balanced', 'Density option for DataView layout' ) }
			/>
			<ToggleGroupControlOption
				key="compact"
				value="compact"
				label={ _x( 'Compact', 'Density option for DataView layout' ) }
			/>
		</ToggleGroupControl>
	);
}
