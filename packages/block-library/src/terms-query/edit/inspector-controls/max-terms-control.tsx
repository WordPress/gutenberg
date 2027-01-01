import { __ } from '@wordpress/i18n';
import { __experimentalNumberControl as NumberControl } from '@wordpress/components';
import type { MaxTermsControlProps } from '../../types';

const MIN_TERMS = 0;
const MAX_TERMS = 100;

export default function MaxTermsControl( {
	label,
	value,
	onChange,
}: MaxTermsControlProps ) {
	return (
		<NumberControl
			label={ label }
			value={ value }
			min={ MIN_TERMS }
			max={ MAX_TERMS }
			onChange={ ( newValue ) => {
				const parsed = parseInt( String( newValue ), 10 );
				if (
					Number.isNaN( parsed ) ||
					parsed < MIN_TERMS ||
					parsed > MAX_TERMS
				) {
					return;
				}
				onChange( parsed );
			} }
			help={ __(
				'Limit the number of terms you want to show. To show all terms, use 0 (zero).'
			) }
			required
		/>
	);
}
