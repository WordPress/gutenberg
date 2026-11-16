import { __ } from '@wordpress/i18n';
import type { BlockDeprecation } from '@wordpress/blocks';
import { navigation as icon } from '@wordpress/icons';
import { select } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { decodeEntities } from '@wordpress/html-entities';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import save from './save';
import deprecated from './deprecated';
import { PRELOADED_NAVIGATION_MENUS_QUERY } from './constants';
import getNavigationMenuBySlug from './get-navigation-menu-by-slug';
import isSlugReferenceEnabled from './is-slug-reference-enabled';
import type {
	EditedNavigationMenuRecord,
	NavigationMenuBlockAttributes,
	NavigationMenuRecord,
} from './types';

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
		label: ( { ref, slug: savedSlug } ) => {
			const slug = isSlugReferenceEnabled() ? savedSlug : undefined;

			// A slug resolves against the Navigation Menus collection, whose
			// records are returned in the `view` context and so carry a
			// rendered title rather than the raw title an edited record
			// carries.
			if ( slug ) {
				const navigationMenus = select( coreStore ).getEntityRecords(
					'postType',
					'wp_navigation',
					PRELOADED_NAVIGATION_MENUS_QUERY
				) as NavigationMenuRecord[] | null;
				const navigationMenu = getNavigationMenuBySlug(
					navigationMenus,
					slug
				);

				if ( ! navigationMenu?.title?.rendered ) {
					return;
				}

				return decodeEntities( navigationMenu.title.rendered );
			}

			if ( ! ref ) {
				return;
			}

			const navigation = select( coreStore ).getEditedEntityRecord(
				'postType',
				'wp_navigation',
				ref
			) as EditedNavigationMenuRecord | undefined;

			if ( ! navigation?.title ) {
				return;
			}

			return decodeEntities( navigation.title );
		},
		deprecated:
			deprecated as BlockDeprecation< NavigationMenuBlockAttributes >[],
	};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
