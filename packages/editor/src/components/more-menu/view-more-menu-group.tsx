import { createSlotFill } from '@wordpress/components';

const { Fill, Slot } = createSlotFill( Symbol( 'ViewMoreMenuGroup' ) );

const ViewMoreMenuGroup = Object.assign( Fill, { Slot } );

export default ViewMoreMenuGroup;
