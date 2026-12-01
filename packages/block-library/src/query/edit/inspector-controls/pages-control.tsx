import { __experimentalNumberControl as NumberControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import type { PagesControlProps } from '../../types';

export const PagesControl = ( { pages, onChange }: PagesControlProps ) => {
	return (
		<NumberControl
			label={ __( 'Max pages to show' ) }
			value={ pages }
			min={ 0 }
			onChange={ ( newPages ) => {
				const numericPages = Number( newPages );
				if ( isNaN( numericPages ) || numericPages < 0 ) {
					return;
				}
				onChange( { pages: numericPages } );
			} }
			help={ __(
				'Limit the pages you want to show, even if the query has more results. To show all pages use 0 (zero).'
			) }
		/>
	);
};

export default PagesControl;
