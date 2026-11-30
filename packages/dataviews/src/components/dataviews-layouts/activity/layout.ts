import { __ } from '@wordpress/i18n';
import { scheduled } from '@wordpress/icons';
import Component from '.';
import DensityPicker from '../utils/density-picker';
import { LAYOUT_ACTIVITY } from '../../../constants';
import type { DataViewsLayoutDefinition } from '../types';

const layout: DataViewsLayoutDefinition = {
	type: LAYOUT_ACTIVITY,
	label: __( 'Activity' ),
	component: Component,
	icon: scheduled,
	viewConfigOptions: DensityPicker,
};

export default layout;
