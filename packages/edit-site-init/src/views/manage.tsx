import type { ComponentType } from 'react';
import { useEffect, useState } from '@wordpress/element';
import { loadRouteStage } from './route-module';

/*
 * The management drawers travel with the list routes' content modules, as
 * `stage.ManageDrawer`, since a content module only exports its stage.
 */
export const POST_LIST_MODULE = 'wp/routes/post-list/content';
export const TEMPLATE_LIST_MODULE = 'wp/routes/template-list/content';
export const TEMPLATE_PART_LIST_MODULE = 'wp/routes/template-part-list/content';
export const PATTERN_LIST_MODULE = 'wp/routes/pattern-list/content';
export const NAVIGATION_LIST_MODULE = 'wp/routes/navigation-list/content';

export interface ManageDrawerProps {
	postType: string;
	open: boolean;
	onOpenChange: ( open: boolean ) => void;
	onAddItem?: () => void;
}

/**
 * Starts loading a management drawer, so it's ready by the time it's asked
 * for, such as while the pointer rests on the button that opens it.
 *
 * @param module The list route's content module.
 * @return The drawer component, once loaded.
 */
export function loadManageDrawer( module: string ) {
	return loadRouteStage( module ).then(
		( stage ) => stage.ManageDrawer as ComponentType< ManageDrawerProps >
	);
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
	/*
	 * Whether the drawer has rendered closed. It only slides in when it opens
	 * after that, so the first time, it renders closed before it opens.
	 */
	const [ hasRendered, setHasRendered ] = useState( false );
	useEffect( () => {
		if ( open && ! ManageDrawer ) {
			loadManageDrawer( module ).then( ( component ) =>
				setManageDrawer( () => component )
			);
		}
	}, [ open, ManageDrawer, module ] );
	useEffect( () => {
		if ( ManageDrawer ) {
			setHasRendered( true );
		}
	}, [ ManageDrawer ] );
	if ( ! ManageDrawer ) {
		return null;
	}
	return (
		<ManageDrawer
			postType={ postType }
			open={ open && hasRendered }
			onOpenChange={ ( isOpen ) => ! isOpen && onClose() }
			onAddItem={ onAddItem }
		/>
	);
}
