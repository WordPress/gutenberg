import { select } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { decodeEntities } from '@wordpress/html-entities';

interface NavigationAttributes {
	ref?: number;
}

/**
 * Returns the title of the Navigation Menu used by a Navigation block, for
 * use as the block's label.
 *
 * @param attributes     Navigation block attributes.
 * @param attributes.ref ID of the Navigation Menu.
 * @return The decoded menu title, or undefined if it is not available yet.
 */
export default function getNavigationMenuLabel( {
	ref,
}: NavigationAttributes ): string | undefined {
	if ( ! ref ) {
		return undefined;
	}

	const {
		canUser,
		getEditedEntityRecord,
		getEntityRecord,
		hasFinishedResolution,
	} = select( coreStore );
	const resource = { kind: 'postType', name: 'wp_navigation' };
	const menuResource = { ...resource, id: ref };

	const canCreate = canUser( 'create', resource );
	if ( canCreate === undefined ) {
		return undefined;
	}

	// The block checks whether the user can update the menu, so the label
	// waits for that check and adds no request of its own. For users who can
	// create menus, the block makes the check once their editable menus have
	// loaded, so the label must not start it early.
	if (
		canCreate &&
		! hasFinishedResolution( 'canUser', [ 'update', menuResource ] )
	) {
		return undefined;
	}
	const canUpdate = canUser( 'update', menuResource );

	// Like the block, users who can create menus load the editable record
	// unless they cannot update this menu. A failed check, such as for a
	// deleted menu, leaves `canUpdate` undefined.
	let canUseEditContext: boolean;
	if ( canCreate ) {
		canUseEditContext = canUpdate !== false;
	} else if ( canUpdate === undefined ) {
		return undefined;
	} else {
		canUseEditContext = canUpdate;
	}

	// A user who cannot update the menu can only load it in view context,
	// where the title is an object holding only the rendered value.
	let title: string | undefined;
	if ( canUseEditContext ) {
		// The edited record flattens raw attributes such as `title` to strings.
		const navigation = getEditedEntityRecord(
			'postType',
			'wp_navigation',
			ref
		) as { title?: string } | false;
		title = navigation ? navigation.title : undefined;
	} else {
		title = getEntityRecord( 'postType', 'wp_navigation', ref, {
			context: 'view',
		} )?.title?.rendered;
	}

	if ( ! title ) {
		return undefined;
	}

	return decodeEntities( title );
}
