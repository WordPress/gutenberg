import { more as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import blockJson from './block.json';
import save from './save';
import transforms from './transforms';
import type { MoreAttributes } from './types';

const metadata: BlockModule< MoreAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< MoreAttributes >[ 'settings' ] = {
	icon,
	example: {},
	__experimentalLabel( attributes, { context } ) {
		const customName = (
			attributes?.metadata as { name?: string } | undefined
		 )?.name;

		if (
			( context === 'list-view' || context === 'breadcrumb' ) &&
			customName
		) {
			return customName;
		}

		if ( context === 'accessibility' ) {
			return attributes.customText;
		}

		return undefined;
	},
	transforms,
	edit,
	save,
};

export const init = () => initBlock( { name, metadata, settings } );
