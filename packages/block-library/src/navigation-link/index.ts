import { _x, sprintf } from '@wordpress/i18n';
import { customLink as linkIcon } from '@wordpress/icons';
import { addFilter } from '@wordpress/hooks';
import type { BlockConfiguration } from '@wordpress/blocks';
import deprecated from './deprecated';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import save from './save';
import { enhanceNavigationLinkVariations } from './hooks';
import transforms from './transforms';
import variations from './variations';
import type { NavigationLinkAttributes } from './types';

const metadata: BlockModule< NavigationLinkAttributes >[ 'metadata' ] =
	blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< NavigationLinkAttributes >[ 'settings' ] = {
	icon: linkIcon,

	__experimentalLabel( attributes, { context } ) {
		if ( context === 'list-view' ) {
			return attributes?.label;
		}

		if ( context === 'appender' ) {
			const type = attributes?.type || 'link';
			return sprintf(
				/* translators: %s: block type (e.g., 'page', 'post', 'category') */
				_x( 'Add %s', 'add default block type' ),
				type
			);
		}

		// Backwards compatibility - return label for unknown contexts
		return attributes?.label;
	},

	merge( leftAttributes, { label: rightLabel = '' } ) {
		return {
			...leftAttributes,
			label: leftAttributes.label! + rightLabel,
		};
	},

	edit: edit as BlockConfiguration< NavigationLinkAttributes >[ 'edit' ],

	save,

	example: {
		attributes: {
			label: _x( 'Example Link', 'navigation link preview example' ),
			url: 'https://example.com',
		},
	},

	deprecated:
		deprecated as BlockConfiguration< NavigationLinkAttributes >[ 'deprecated' ],
	transforms,
	variations,
};

export const init = () => {
	addFilter(
		'blocks.registerBlockType',
		'core/navigation-link',
		enhanceNavigationLinkVariations
	);

	return initBlock( {
		name,
		metadata,
		settings,
	} );
};
