import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import PatternEdit from './edit';
import type { PatternAttributes } from './types';

const { name } = metadata;
export { metadata, name };

export const settings: BlockModule< PatternAttributes >[ 'settings' ] = {
	edit: PatternEdit,
};

export const init = () => initBlock( { name, metadata, settings } );
