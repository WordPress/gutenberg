import { createSlotFill } from '@wordpress/components';
import EnablePanelOption from './enable-panel';

const { Fill, Slot } = createSlotFill(
	'EnablePluginDocumentSettingPanelOption'
);

const EnablePluginDocumentSettingPanelOption = ( {
	label,
	panelName,
}: {
	label?: string;
	panelName: string;
} ) => (
	<Fill>
		<EnablePanelOption label={ label } panelName={ panelName } />
	</Fill>
);

EnablePluginDocumentSettingPanelOption.Slot = Slot;

export default EnablePluginDocumentSettingPanelOption;
