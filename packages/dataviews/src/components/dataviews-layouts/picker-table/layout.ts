import { __ } from '@wordpress/i18n';
import { blockTable } from '@wordpress/icons';
import Component from '.';
import DensityPicker from '../utils/density-picker';
import { LAYOUT_PICKER_TABLE } from '../../../constants';
import type { DataViewsLayoutDefinition } from '../types';

const layout: DataViewsLayoutDefinition = {
	type: LAYOUT_PICKER_TABLE,
	label: __( 'Table' ),
	component: Component,
	icon: blockTable,
	viewConfigOptions: DensityPicker,
	isPicker: true,
};

export default layout;
