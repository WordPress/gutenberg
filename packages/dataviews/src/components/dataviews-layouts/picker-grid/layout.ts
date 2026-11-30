import { __ } from '@wordpress/i18n';
import { category } from '@wordpress/icons';
import Component from '.';
import GridConfigOptions from '../utils/grid-config-options';
import { LAYOUT_PICKER_GRID } from '../../../constants';
import type { DataViewsLayoutDefinition } from '../types';

const layout: DataViewsLayoutDefinition = {
	type: LAYOUT_PICKER_GRID,
	label: __( 'Grid' ),
	component: Component,
	icon: category,
	viewConfigOptions: GridConfigOptions,
	isPicker: true,
};

export default layout;
