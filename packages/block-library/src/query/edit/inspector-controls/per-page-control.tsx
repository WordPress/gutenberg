import { InputControl } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import { useBoundedIntegerInput } from '../../../utils/hooks';
import type { PerPageControlProps } from '../../types';

const MIN_POSTS_PER_PAGE = 1;
const MAX_POSTS_PER_PAGE = 100;

const PerPageControl = ( {
	perPage,
	offset = 0,
	onChange,
}: PerPageControlProps ) => {
	const parsedPerPage = parseInt( String( perPage ), 10 );
	const inputProps = useBoundedIntegerInput( {
		value: Number.isNaN( parsedPerPage ) ? undefined : parsedPerPage,
		min: MIN_POSTS_PER_PAGE,
		max: MAX_POSTS_PER_PAGE,
		onChange: ( nextPerPage ) =>
			onChange( { perPage: nextPerPage, offset } ),
	} );

	return (
		<InputControl
			type="number"
			label={ __( 'Items per page' ) }
			min={ MIN_POSTS_PER_PAGE }
			max={ MAX_POSTS_PER_PAGE }
			step={ 1 }
			required
			{ ...inputProps }
		/>
	);
};

export default PerPageControl;
