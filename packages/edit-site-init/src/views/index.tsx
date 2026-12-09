import { dispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { layout, navigation, symbol } from '@wordpress/icons';
import { store as bootStore } from '@wordpress/boot';
import { TemplatesView } from './templates';
import { PatternsView } from './patterns';
import { MenusView } from './menus';

/**
 * Registers the site editor's views in the rail's Site editor section, after
 * Styles, which the editor adds itself.
 *
 * Pages and site identity have views of their own here too, which the rail
 * leaves out: wp-admin, a link away in the rail, is where pages are managed.
 */
export function registerViews() {
	const views = [
		{
			id: 'menus',
			label: __( 'Navigation' ),
			icon: navigation,
			component: MenusView,
		},
		{
			id: 'patterns',
			label: __( 'Patterns' ),
			icon: symbol,
			component: PatternsView,
		},
		{
			id: 'templates',
			label: __( 'Templates' ),
			icon: layout,
			component: TemplatesView,
		},
	];

	views.forEach( ( { id, label, icon, component }, order ) => {
		dispatch( bootStore ).registerView( {
			id,
			label,
			icon,
			order,
			component,
		} );
	} );
}
