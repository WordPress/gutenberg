import type { ComponentType } from 'react';
import { useEffect, useState } from '@wordpress/element';

/*
 * The management drawers travel with the list routes' content modules, as
 * `stage.ManageDrawer`, since a content module only exports its stage.
 */
export const POST_LIST_MODULE = 'wp/routes/post-list/content';
export const TEMPLATE_LIST_MODULE = 'wp/routes/template-list/content';

export interface ManageDrawerProps {
	postType: string;
	open: boolean;
	onOpenChange: ( open: boolean ) => void;
	onAddItem?: () => void;
}

const drawers = new Map<
	string,
	Promise< ComponentType< ManageDrawerProps > >
>();

function loadManageDrawer( module: string ) {
	if ( ! drawers.has( module ) ) {
		drawers.set(
			module,
			// The module id is a variable, so the bundler leaves the import to
			// the page's import map, the way boot loads route modules.
			import( /* webpackIgnore: true */ module ).then(
				( loaded ) => loaded.stage.ManageDrawer
			)
		);
	}
	return drawers.get( module )!;
}

/**
 * A list for acting on many items at once, in a drawer over the editor. It
 * loads from its route's module the first time it's asked for.
 *
 * @param props           Component props.
 * @param props.module    The list route's content module.
 * @param props.postType  The post type to manage.
 * @param props.open      Whether the drawer is open.
 * @param props.onClose   Closes the drawer.
 * @param props.onAddItem Starts a new item, when the drawer offers it.
 */
export function Manage( {
	module,
	postType,
	open,
	onClose,
	onAddItem,
}: {
	module: string;
	postType: string;
	open: boolean;
	onClose: () => void;
	onAddItem?: () => void;
} ) {
	const [ ManageDrawer, setManageDrawer ] =
		useState< ComponentType< ManageDrawerProps > | null >( null );
	useEffect( () => {
		if ( open && ! ManageDrawer ) {
			loadManageDrawer( module ).then( ( component ) =>
				setManageDrawer( () => component )
			);
		}
	}, [ open, ManageDrawer, module ] );
	if ( ! ManageDrawer ) {
		return null;
	}
	return (
		<ManageDrawer
			postType={ postType }
			open={ open }
			onOpenChange={ ( isOpen ) => ! isOpen && onClose() }
			onAddItem={ onAddItem }
		/>
	);
}
