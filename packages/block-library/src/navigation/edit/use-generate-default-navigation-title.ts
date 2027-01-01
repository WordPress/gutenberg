import { Disabled } from '@wordpress/components';
import { store as coreStore } from '@wordpress/core-data';
import { useRegistry } from '@wordpress/data';
import { useContext, useCallback } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import useTemplatePartAreaLabel from '../use-template-part-area-label';
import type { NavigationMenuRecord } from '../types';

const DRAFT_MENU_PARAMS = [
	'postType',
	'wp_navigation',
	{ status: 'draft', per_page: -1 },
] as const;

const PUBLISHED_MENU_PARAMS = [
	'postType',
	'wp_navigation',
	{ per_page: -1, status: 'publish' },
] as const;

export default function useGenerateDefaultNavigationTitle( clientId?: string ) {
	// The block will be disabled in a block preview, use this as a way of
	// avoiding the side-effects of this component for block previews.
	const isDisabled = useContext( Disabled.Context );

	// Because we can't conditionally call hooks, pass an undefined client id
	// arg to bypass the expensive `useTemplateArea` code. The hook will return
	// early.
	const area = useTemplatePartAreaLabel( isDisabled ? undefined : clientId );

	const registry = useRegistry();
	return useCallback(
		async ( suppliedTitle?: string | null ) => {
			// Ensure other navigation menus have loaded so an
			// accurate name can be created.
			if ( isDisabled ) {
				return suppliedTitle || '';
			}
			const { getEntityRecords } = registry.resolveSelect( coreStore );

			const [ draftNavigationMenus, navigationMenus ] =
				( await Promise.all( [
					getEntityRecords( ...DRAFT_MENU_PARAMS ),
					getEntityRecords( ...PUBLISHED_MENU_PARAMS ),
				] ) ) as [ NavigationMenuRecord[], NavigationMenuRecord[] ];

			const title =
				suppliedTitle ||
				( area
					? sprintf(
							// translators: %s: the name of a menu (e.g. Header menu).
							__( '%s menu' ),
							area
						)
					: // translators: 'menu' as in website navigation menu.
						__( 'Menu' ) );

			const existingTitles = new Set(
				[ ...draftNavigationMenus, ...navigationMenus ].map(
					( menu ) => menu?.title?.raw
				)
			);

			// Append a number to the end of the title if a menu with
			// the same name exists.
			let titleWithCount = title;
			let suffix = 2;
			while ( existingTitles.has( titleWithCount ) ) {
				titleWithCount = `${ title } ${ suffix++ }`;
			}

			return titleWithCount || '';
		},
		[ isDisabled, area, registry ]
	);
}
