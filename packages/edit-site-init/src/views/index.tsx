import { dispatch } from '@wordpress/data';
import { __, _x } from '@wordpress/i18n';
import { layout, navigation, siteLogo, symbol } from '@wordpress/icons';
import { store as bootStore } from '@wordpress/boot';
import { TemplatesView } from './templates';
import { PatternsView } from './patterns';
import { MenusView } from './menus';
import { IdentityView } from './identity';

/**
 * Registers the site editor's sections, for the rail, in the order it lists
 * them. Styles, which the editor adds itself, comes before them.
 *
 * Pages have a view of their own here too, which is left out: wp-admin, a
 * link away in the menu, is where pages are managed.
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
