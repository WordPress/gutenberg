import { dispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { cog, page, layout, navigation, symbol } from '@wordpress/icons';
import { store as bootStore } from '@wordpress/boot';
import { PagesView } from './pages';
import { TemplatesView } from './templates';
import { PatternsView } from './patterns';
import { MenusView } from './menus';
import { SettingsView, refreshHomepageOnSave } from './settings';

/**
 * Registers the site editor's views in the editor's rail. The editor adds the
 * inserter and List View after them.
 */
export function registerViews() {
	const views = [
		{
			id: 'pages',
			label: __( 'Pages' ),
			icon: page,
			component: PagesView,
		},
		{
			id: 'templates',
			label: __( 'Templates' ),
			icon: layout,
			component: TemplatesView,
		},
		{
			id: 'patterns',
			label: __( 'Patterns' ),
			icon: symbol,
			component: PatternsView,
		},
		{
			id: 'menus',
			label: __( 'Menus' ),
			icon: navigation,
			component: MenusView,
		},
		{
			id: 'settings',
			label: __( 'Settings' ),
			icon: cog,
			component: SettingsView,
		},
	];

	refreshHomepageOnSave();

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
