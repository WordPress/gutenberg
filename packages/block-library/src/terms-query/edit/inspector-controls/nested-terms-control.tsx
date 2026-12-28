import { ToggleControl } from '@wordpress/components';
import type { NestedTermsControlProps } from '../../types';

export default function NestedTermsControl( {
	value,
	onChange,
	...props
}: NestedTermsControlProps ) {
	return (
		<ToggleControl checked={ value } onChange={ onChange } { ...props } />
	);
}
