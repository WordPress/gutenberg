import { __experimentalNumberControl as NumberControl } from '@wordpress/components';
import { _x } from '@wordpress/i18n';
import type { OffsetControlProps } from '../../types';

const MIN_OFFSET = 0;
const MAX_OFFSET = 100;

export const OffsetControl = ( {
	offset = 0,
	onChange,
}: OffsetControlProps ) => {
	return (
		<NumberControl
			label={ _x( 'Offset', 'Number of posts to skip in a query' ) }
			value={ offset }
			min={ MIN_OFFSET }
			onChange={ ( newOffset ) => {
				const numericOffset = Number( newOffset );
				if (
					isNaN( numericOffset ) ||
					numericOffset < MIN_OFFSET ||
					numericOffset > MAX_OFFSET
				) {
					return;
				}
				onChange( { offset: numericOffset } );
			} }
		/>
	);
};

export default OffsetControl;
