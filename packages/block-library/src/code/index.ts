import { __ } from '@wordpress/i18n';
import { code as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import blockJson from './block.json';
import save from './save';
import transforms from './transforms';
import type { CodeAttributes } from './types';

const metadata = blockJson as BlockModule< CodeAttributes >[ 'metadata' ];
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< CodeAttributes >[ 'settings' ] = {
	icon,
	example: {
		attributes: {
			/* eslint-disable @wordpress/i18n-no-collapsible-whitespace */
			// translators: Preserve \n markers for line breaks
			content: __(
				'// A “block” is the abstract term used\n// to describe units of markup that\n// when composed together, form the\n// content or layout of a page.\nregisterBlockType( name, settings );'
			),
			/* eslint-enable @wordpress/i18n-no-collapsible-whitespace */
		},
	},
	merge( attributes, attributesToMerge ) {
		return {
			content: attributes.content + '\n\n' + attributesToMerge.content,
		};
	},
	transforms,
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
