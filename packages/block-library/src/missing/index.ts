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
				// @ts-expect-error Bug: BlockType has `title` directly, not `settings.title`.
				return originalBlockType.settings.title || originalName;
			}

			return '';
		}
	},
	edit,
	save,
};

export const init = () => initBlock( { name, metadata, settings } );
