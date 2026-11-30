import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import edit from './edit';
import metadata from './block.json';
import save from './save';
import transforms from './transforms';
import type { TextColumnsAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< TextColumnsAttributes >[ 'settings' ] = {
	transforms,
	getEditWrapperProps(
		attributes
	): Record< string, string | number | boolean > {
		const { width } = attributes;
		if ( 'wide' === width || 'full' === width ) {
			return { 'data-align': width };
		}
		return {};
	},
	edit,
	save,
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< TextColumnsAttributes >[ 'metadata' ],
		settings,
	} );
