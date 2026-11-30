import { __, isRTL } from '@wordpress/i18n';
import { formatListBullets, formatListBulletsRTL } from '@wordpress/icons';
import Component from '.';
import DensityPicker from '../utils/density-picker';
import { LAYOUT_LIST } from '../../../constants';
import type { DataViewsLayoutDefinition } from '../types';

const layout: DataViewsLayoutDefinition = {
	type: LAYOUT_LIST,
	label: __( 'List' ),
	component: Component,
	icon: isRTL() ? formatListBulletsRTL : formatListBullets,
	viewConfigOptions: DensityPicker,
};

export default layout;
