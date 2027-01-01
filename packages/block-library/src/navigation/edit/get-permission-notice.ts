import { __ } from '@wordpress/i18n';

interface PermissionNoticeArgs {
	/** The ID of the Navigation Menu selected by the block, if any. */
	ref?: number | null;
	/**
	 * Whether the block references a menu, by ID or by slug. Defaults to
	 * whether `ref` is set.
	 */
	hasMenuReference?: boolean;
	/** Whether the user can view the selected menu but not edit it. */
	isNavigationMenuReadOnly: boolean;
	/** `undefined` until the permission resolves, then `true` or `false`. */
	canUserCreateNavigationMenus?: boolean;
}

/**
 * Returns the message that tells the user what they aren't allowed to do
 * with the Navigation block's menu, if anything.
 *
 * @param args                              Arguments.
 * @param args.ref                          The ID of the selected Navigation Menu.
 * @param args.hasMenuReference             Whether the block references a menu, by ID or by slug.
 * @param args.isNavigationMenuReadOnly     Whether the user can view the selected menu but not edit it.
 * @param args.canUserCreateNavigationMenus Whether the user can create Navigation Menus.
 * @return The message, or `undefined` when there is nothing to tell the user.
 */
export default function getPermissionNotice( {
	ref,
	hasMenuReference = !! ref,
	isNavigationMenuReadOnly,
	canUserCreateNavigationMenus,
}: PermissionNoticeArgs ): string | undefined {
	if ( isNavigationMenuReadOnly ) {
		return __(
			'You can view this Menu, but you do not have permission to edit it.'
		);
	}

	if ( ! hasMenuReference && canUserCreateNavigationMenus === false ) {
		return __( 'You do not have permission to create Navigation Menus.' );
	}

	return undefined;
}
