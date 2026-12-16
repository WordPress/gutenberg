import { createSlotFill } from '@wordpress/components';

const { Fill: ViewMoreMenuGroup, Slot } = createSlotFill(
	Symbol( 'ViewMoreMenuGroup' )
);

export default Object.assign( ViewMoreMenuGroup, { Slot } );
