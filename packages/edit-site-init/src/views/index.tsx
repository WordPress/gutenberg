import { dispatch } from '@wordpress/data';
import { __, _x } from '@wordpress/i18n';
import { layout, navigation, siteLogo, symbol } from '@wordpress/icons';
import { store as bootStore } from '@wordpress/boot';
import { TemplatesView } from './templates';
import { PatternsView } from './patterns';
import { MenusView } from './menus';
import { IdentityView } from './identity';

/**
 * Registers the site editor's sections, for the rail and the site editor's
 * menu. Styles, which the editor adds itself, is listed after site identity.
 *
 * Pages have a view of their own here too, which is left out: wp-admin, a
 * link away in the menu, is where pages are managed.
 */
export function registerViews() {
	const views = [
		{
			id: 'identity',
			label: _x( 'Identity', 'site identity' ),
			icon: siteLogo,
			component: IdentityView,
		},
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
