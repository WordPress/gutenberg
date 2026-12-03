import { createSlotFill } from '@wordpress/components';

const { Fill: ToolsMoreMenuGroup, Slot } = createSlotFill(
	Symbol( 'ToolsMoreMenuGroup' )
);

export default Object.assign( ToolsMoreMenuGroup, { Slot } );
