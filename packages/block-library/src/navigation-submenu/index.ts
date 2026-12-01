import { page, addSubmenu } from '@wordpress/icons';
import { _x } from '@wordpress/i18n';
import type { BlockConfiguration } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import edit from './edit';
import save from './save';
import transforms from './transforms';
import type {
	NavigationSubmenuAttributes,
	NavigationSubmenuIconContext,
} from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< NavigationSubmenuAttributes >[ 'settings' ] =
	{
		icon: ( ( { context }: NavigationSubmenuIconContext ) => {
			if ( context === 'list-view' ) {
				return page;
			}
			return addSubmenu;
		} ) as unknown as BlockConfiguration< NavigationSubmenuAttributes >[ 'icon' ],
		__experimentalLabel( attributes, { context } ) {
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
		metadata:
			metadata as unknown as BlockModule< NavigationSubmenuAttributes >[ 'metadata' ],
		settings,
	} );
