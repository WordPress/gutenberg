import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import blockJson from './block.json';
import save from './save';
import transforms from './transforms';
import type { TextColumnsAttributes } from './types';

const metadata: BlockModule< TextColumnsAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< TextColumnsAttributes >[ 'settings' ] = {
	transforms,
	getEditWrapperProps( attributes ) {
		const { width } = attributes;
		if ( 'wide' === width || 'full' === width ) {
			return { 'data-align': width };
		}
		return undefined;
	},
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata,
		settings,
	} );
