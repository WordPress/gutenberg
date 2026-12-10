import { share as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import blockJson from './block.json';
import save from './save';
import type { SocialLinksBlockAttributes } from './types';

const metadata =
	blockJson as BlockModule< SocialLinksBlockAttributes >[ 'metadata' ];
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< SocialLinksBlockAttributes >[ 'settings' ] =
	{
		example: {
			innerBlocks: [
				{
					name: 'core/social-link',
					attributes: {
						service: 'wordpress',
						url: 'https://wordpress.org',
					},
				},
				{
					name: 'core/social-link',
					attributes: {
						service: 'facebook',
						url: 'https://www.facebook.com/WordPress/',
					},
				},
				{
					name: 'core/social-link',
					attributes: {
						service: 'twitter',
						url: 'https://twitter.com/WordPress',
					},
				},
			],
		},
		icon,
		edit,
		save,
		deprecated,
	};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
