import { getBlockType } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import blockJson from './block.json';
import save from './save';
import type { MissingAttributes } from './types';

const metadata: BlockModule< MissingAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< MissingAttributes >[ 'settings' ] = {
	__experimentalLabel( attributes, { context } ) {
		if ( context === 'accessibility' ) {
			const { originalName } = attributes;

			const originalBlockType = originalName
				? getBlockType( originalName )
				: undefined;

			if ( originalBlockType ) {
				return originalBlockType.title || originalName;
			}

			return '';
		}

		return undefined;
	},
	edit,
	save,
};

export const init = () => initBlock( { name, metadata, settings } );
