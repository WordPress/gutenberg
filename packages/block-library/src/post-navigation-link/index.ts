import { __ } from '@wordpress/i18n';
import { next as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import metadata from './block.json';
import edit from './edit';
import variations from './variations';
import deprecated from './deprecated';
import type { BlockModule } from '../utils/types';
import type { PostNavigationLinkAttributes } from './types';

const { name } = metadata;
export { metadata, name };

export const settings: BlockModule< PostNavigationLinkAttributes >[ 'settings' ] =
	{
		icon,
		edit,
		variations,
		deprecated,
		example: {
			attributes: {
				label: __( 'Next post' ),
				arrow: 'arrow',
			},
		},
	};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< PostNavigationLinkAttributes >[ 'metadata' ],
		settings,
	} );
