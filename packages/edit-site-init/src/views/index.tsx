import { dispatch } from '@wordpress/data';
import { __, _x } from '@wordpress/i18n';
import { layout, navigation, siteLogo, sites, symbol } from '@wordpress/icons';
import { store as bootStore } from '@wordpress/boot';
import { OverviewView } from './overview';
import { TemplatesActions, TemplatesView } from './templates';
import { PatternsActions, PatternsView } from './patterns';
import { MenusActions, MenusView } from './menus';
import { IdentityView } from './identity';

/**
 * Registers the site editor's sections, for the rail, in the order it lists
 * them. Styles, which the editor adds itself, comes after the overview.
 *
 * Pages have a view of their own here too, which is left out: wp-admin, a
 * link away in the menu, is where pages are managed.
 */
export function registerViews() {
	const views = [
		{
			id: 'overview',
			label: __( 'Site overview' ),
			icon: sites,
			component: OverviewView,
		},
		{
			id: 'menus',
			label: __( 'Navigation' ),
			icon: navigation,
			component: MenusView,
			actions: MenusActions,
		},
		{
			id: 'patterns',
			label: __( 'Patterns' ),
			icon: symbol,
			component: PatternsView,
			actions: PatternsActions,
		},
		{
			id: 'templates',
			label: __( 'Templates' ),
			icon: layout,
			component: TemplatesView,
			actions: TemplatesActions,
		},
		{
			id: 'identity',
			label: _x( 'Identity', 'site identity' ),
			icon: siteLogo,
			component: IdentityView,
		},
	];

	views.forEach( ( view, order ) => {
		dispatch( bootStore ).registerView( { ...view, order } );
	} );
}
