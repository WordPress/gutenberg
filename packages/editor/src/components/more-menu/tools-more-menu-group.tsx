import { createSlotFill } from '@wordpress/components';

const { Fill, Slot } = createSlotFill( Symbol( 'ToolsMoreMenuGroup' ) );

const ToolsMoreMenuGroup = Object.assign( Fill, { Slot } );

export default ToolsMoreMenuGroup;
