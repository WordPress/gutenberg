import { __ } from '@wordpress/i18n';
import type { BlockDeprecation } from '@wordpress/blocks';
import { navigation as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import save from './save';
import deprecated from './deprecated';
import getNavigationMenuLabel from './get-navigation-menu-label';
import type { NavigationMenuBlockAttributes } from './types';

const metadata =
	blockJson as BlockModule< NavigationMenuBlockAttributes >[ 'metadata' ];
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< NavigationMenuBlockAttributes >[ 'settings' ] =
	{
		icon,
		example: {
			attributes: {
				overlayMenu: 'never',
			},
			innerBlocks: [
				{
					name: 'core/navigation-link',
					attributes: {
						// translators: 'Home' as in a website's home page.
						label: __( 'Home' ),
						url: 'https://make.wordpress.org/',
					},
				},
				{
					name: 'core/navigation-link',
					attributes: {
						// translators: 'About' as in a website's about page.
						label: __( 'About' ),
						url: 'https://make.wordpress.org/',
					},
				},
				{
					name: 'core/navigation-link',
					attributes: {
						// translators: 'Contact' as in a website's contact page.
						label: __( 'Contact' ),
						url: 'https://make.wordpress.org/',
					},
				},
			],
		},
		edit,
		save,
		label: getNavigationMenuLabel,
		deprecated:
			deprecated as BlockDeprecation< NavigationMenuBlockAttributes >[],
	};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
