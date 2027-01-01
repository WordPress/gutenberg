import { __experimentalNumberControl as NumberControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import type { PerPageControlProps } from '../../types';

const MIN_POSTS_PER_PAGE = 1;
const MAX_POSTS_PER_PAGE = 100;

const PerPageControl = ( {
	perPage,
	offset = 0,
	onChange,
}: PerPageControlProps ) => {
	const parsedPerPage = parseInt( String( perPage ), 10 );

	return (
		<NumberControl
			label={ __( 'Items per page' ) }
			min={ MIN_POSTS_PER_PAGE }
			max={ MAX_POSTS_PER_PAGE }
			onChange={ ( newPerPage ) => {
				const parsed = parseInt( String( newPerPage ), 10 );
				if (
					Number.isNaN( parsed ) ||
					parsed < MIN_POSTS_PER_PAGE ||
					parsed > MAX_POSTS_PER_PAGE
				) {
					return;
				}
				onChange( { perPage: parsed, offset } );
			} }
			value={ Number.isNaN( parsedPerPage ) ? '' : parsedPerPage }
			required
		/>
	);
};

export default PerPageControl;
