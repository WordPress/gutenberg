import { getBlockType } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import metadata from './block.json';
import save from './save';
import type { MissingAttributes } from './types';

const { name } = metadata;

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
