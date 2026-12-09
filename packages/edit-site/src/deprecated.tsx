import type { ComponentProps } from 'react';
import {
	PluginMoreMenuItem as EditorPluginMoreMenuItem,
	PluginSidebar as EditorPluginSidebar,
	PluginSidebarMoreMenuItem as EditorPluginSidebarMoreMenuItem,
} from '@wordpress/editor';
import { getPath } from '@wordpress/url';
import deprecated from '@wordpress/deprecated';

const isSiteEditor = getPath( window.location.href )?.includes(
	'site-editor.php'
);

const deprecateSlot = ( name: string ) => {
	deprecated( `wp.editPost.${ name }`, {
		since: '6.6',
		alternative: `wp.editor.${ name }`,
	} );
};

/**
 * @see PluginMoreMenuItem in `@wordpress/editor` package.
 */
export function PluginMoreMenuItem(
	props: ComponentProps< typeof EditorPluginMoreMenuItem >
) {
	if ( ! isSiteEditor ) {
		return null;
	}
	deprecateSlot( 'PluginMoreMenuItem' );
	return <EditorPluginMoreMenuItem { ...props } />;
}

/**
 * @see PluginSidebar in `@wordpress/editor` package.
 */
export function PluginSidebar(
	props: ComponentProps< typeof EditorPluginSidebar >
) {
	if ( ! isSiteEditor ) {
		return null;
	}
	deprecateSlot( 'PluginSidebar' );
	return <EditorPluginSidebar { ...props } />;
}

/**
 * @see PluginSidebarMoreMenuItem in `@wordpress/editor` package.
 */
export function PluginSidebarMoreMenuItem(
	props: ComponentProps< typeof EditorPluginSidebarMoreMenuItem >
) {
	if ( ! isSiteEditor ) {
		return null;
	}
	deprecateSlot( 'PluginSidebarMoreMenuItem' );
	return <EditorPluginSidebarMoreMenuItem { ...props } />;
}
