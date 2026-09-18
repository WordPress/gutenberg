import { __ } from '@wordpress/i18n';
import { ToggleControl } from '@wordpress/components';
import type { QueryPaginationLabelControlProps } from './types';

export function QueryPaginationLabelControl( {
	value,
	onChange,
}: QueryPaginationLabelControlProps ) {
	return (
		<ToggleControl
			label={ __( 'Show label text' ) }
			help={ __(
				'Make label text visible, e.g. "Next Page". Screen readers still announce a hidden label on your site.'
			) }
			onChange={ onChange }
			checked={ value === true }
		/>
	);
}
