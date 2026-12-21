import { __ } from '@wordpress/i18n';
import { InputControl } from '@wordpress/ui';
import { useBoundedIntegerInput } from '../../../utils/hooks';
import type { MaxTermsControlProps } from '../../types';

const MIN_TERMS = 0;
const MAX_TERMS = 100;

export default function MaxTermsControl( {
	value,
	onChange,
	onBlur,
	...props
}: MaxTermsControlProps ) {
	const inputProps = useBoundedIntegerInput( {
		value,
		min: MIN_TERMS,
		max: MAX_TERMS,
		onChange,
	} );

	return (
		<InputControl
			type="number"
			min={ MIN_TERMS }
			max={ MAX_TERMS }
			step={ 1 }
			description={ __(
				'Limit the number of terms you want to show. To show all terms, use 0 (zero).'
			) }
			required
			{ ...props }
			{ ...inputProps }
			onBlur={ ( event ) => {
				inputProps.onBlur();
				onBlur?.( event );
			} }
		/>
	);
}
