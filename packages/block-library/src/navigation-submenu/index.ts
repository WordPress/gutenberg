import { page, addSubmenu } from '@wordpress/icons';
import { __, _x } from '@wordpress/i18n';
import type { BlockConfiguration } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import save from './save';
import isNavigationMenuEditingEnabled from '../navigation/menu-list-view/is-enabled';
import isLabelOnlySubmenu from './is-label-only';
import transforms from './transforms';
import type {
	NavigationSubmenuAttributes,
	NavigationSubmenuIconContext,
} from './types';

const metadata: BlockModule< NavigationSubmenuAttributes >[ 'metadata' ] =
	blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< NavigationSubmenuAttributes >[ 'settings' ] =
	{
		icon: ( { context }: NavigationSubmenuIconContext ) => {
			if ( context === 'list-view' ) {
				return page;
			}
			return addSubmenu;
		},
		label( attributes, { context } ) {
			const { label } = attributes;

			const customName = attributes?.metadata?.name as string | undefined;

			// In the list view and breadcrumb, use the block's menu label as the label.
			// If the menu label is empty, fall back to the default label.
			if (
				( context === 'list-view' || context === 'breadcrumb' ) &&
				customName
			) {
				return customName;
			}

			return label;
		},
		// A label-only submenu (#86936) has no link of its own and only opens
		// its items. As a variation it gets its own icon, title and
		// description in the list view and block card, so it reads as
		// different from a link.
		variations: isNavigationMenuEditingEnabled()
			? [
					{
						name: 'label-only',
						title: __( 'Label-only submenu' ),
						description: __(
							'A submenu heading that doesn’t link anywhere. It opens and closes its items.'
						),
						icon: addSubmenu,
						attributes: {},
						isActive: ( blockAttributes ) =>
							isLabelOnlySubmenu( blockAttributes ),
						scope: [],
					},
				]
			: undefined,
		edit: edit as BlockConfiguration< NavigationSubmenuAttributes >[ 'edit' ],
		example: {
			attributes: {
				label: _x(
					'About',
					'Example link text for Navigation Submenu'
				),
				type: 'page',
			},
		},
		save,
		transforms,
	};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
