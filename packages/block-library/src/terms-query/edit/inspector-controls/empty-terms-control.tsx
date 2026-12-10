import { ToggleControl } from '@wordpress/components';
import type { EmptyTermsControlProps } from '../../types';

export default function EmptyTermsControl( {
	value,
	onChange,
	...props
}: EmptyTermsControlProps ) {
	return (
		<ToggleControl
			checked={ ! value }
			onChange={ ( showEmpty ) => onChange( ! showEmpty ) }
			{ ...props }
		/>
	);
}
