import { dispatch } from '@wordpress/data';
import { __, _x } from '@wordpress/i18n';
import { page, layout, navigation, siteLogo, symbol } from '@wordpress/icons';
import { store as bootStore } from '@wordpress/boot';
import { PagesView } from './pages';
import { TemplatesView } from './templates';
import { PatternsView } from './patterns';
import { MenusView } from './menus';
import { IdentityView } from './identity';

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
			id: 'identity',
			label: _x( 'Identity', 'site identity' ),
			icon: siteLogo,
			component: IdentityView,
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
