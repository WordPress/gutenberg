import { dispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { page, layout, navigation, siteLogo } from '@wordpress/icons';
import { store as bootStore } from '@wordpress/boot';
import { Placeholder } from './placeholder';

/**
 * Registers the site editor's views in the editor's rail. The editor adds the
 * inserter and List View after them.
 */
export function registerViews() {
	const views = [
		{ id: 'pages', label: __( 'Pages' ), icon: page },
		{ id: 'templates', label: __( 'Templates' ), icon: layout },
		{ id: 'menus', label: __( 'Menus' ), icon: navigation },
		{ id: 'identity', label: __( 'Identity' ), icon: siteLogo },
	];

	views.forEach( ( { id, label, icon }, order ) => {
		dispatch( bootStore ).registerView( {
			id,
			label,
			icon,
			order,
			component: () => <Placeholder icon={ icon } title={ label } />,
		} );
	} );
}
