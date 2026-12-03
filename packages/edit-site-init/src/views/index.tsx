import { dispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { page, layout, navigation, siteLogo } from '@wordpress/icons';
import { store as bootStore } from '@wordpress/boot';
import { Placeholder } from './placeholder';
import { PagesView } from './pages';
import { TemplatesView } from './templates';
import { MenusView } from './menus';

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
			id: 'menus',
			label: __( 'Menus' ),
			icon: navigation,
			component: MenusView,
		},
		{ id: 'identity', label: __( 'Identity' ), icon: siteLogo },
	];

	views.forEach( ( { id, label, icon, component }, order ) => {
		dispatch( bootStore ).registerView( {
			id,
			label,
			icon,
			order,
			component:
				component ??
				( () => <Placeholder icon={ icon } title={ label } /> ),
		} );
	} );
}
