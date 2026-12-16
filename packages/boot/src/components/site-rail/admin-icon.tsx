import {
	brush,
	cog,
	comment,
	dashboard,
	home,
	link,
	media,
	page,
	people,
	pin,
	plugins,
	settings,
	tool,
} from '@wordpress/icons';
import {
	// The rail and its menu are built with `@wordpress/ui` throughout.
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import styles from './style.module.scss';

/**
 * The icons of wp-admin's own sections, as the site editor draws them.
 */
const ICONS: Record< string, React.JSX.Element > = {
	'dashicons-dashboard': dashboard,
	'dashicons-admin-home': home,
	'dashicons-admin-post': pin,
	'dashicons-admin-media': media,
	'dashicons-admin-links': link,
	'dashicons-admin-page': page,
	'dashicons-admin-comments': comment,
	'dashicons-admin-appearance': brush,
	'dashicons-admin-plugins': plugins,
	'dashicons-admin-users': people,
	'dashicons-admin-tools': tool,
	'dashicons-admin-settings': settings,
	'dashicons-admin-generic': cog,
};

/**
 * The icon of one of wp-admin's sections, for its item in the menu. A plugin
 * registers its section's as the name of a Dashicon, as an SVG or as the URL
 * of an image. One that draws it with its own styles, which only wp-admin's
 * menu has, gets the icon of plugins.
 *
 * @param props      Component props.
 * @param props.icon The icon, as it was registered.
 */
export function AdminIcon( { icon = '' }: { icon?: string } ) {
	if ( ICONS[ icon ] ) {
		return <Menu.PrefixIcon icon={ ICONS[ icon ] } />;
	}
	if ( /^dashicons-[\w-]+$/.test( icon ) ) {
		return (
			<span className={ `dashicons ${ icon } ${ styles.dashicon }` } />
		);
	}
	// Only base64, so nothing in it can end the URL it is put in.
	if ( /^data:image\/svg\+xml;base64,[\w+/=]+$/.test( icon ) ) {
		return (
			<span
				className={ styles[ 'svg-icon' ] }
				// Drawn in the color of the item's text, as wp-admin does.
				style={ { maskImage: `url("${ icon }")` } }
			/>
		);
	}
	if ( /^https?:\/\//.test( icon ) ) {
		return <img className={ styles[ 'image-icon' ] } src={ icon } alt="" />;
	}
	return <Menu.PrefixIcon icon={ plugins } />;
}
