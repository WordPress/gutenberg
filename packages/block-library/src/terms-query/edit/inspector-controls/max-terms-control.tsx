import { __ } from '@wordpress/i18n';
import { RangeControl } from '@wordpress/components';
import type { MaxTermsControlProps } from '../../types';

export default function MaxTermsControl( {
	value,
	onChange,
	...props
}: MaxTermsControlProps ) {
	return (
		<RangeControl
			value={ value }
			min={ 0 }
			max={ 100 }
			onChange={ onChange }
			help={ __(
				'Limit the number of terms you want to show. To show all terms, use 0 (zero).'
			) }
			{ ...props }
		/>
	);
}
