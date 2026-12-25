import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import PatternEdit from './edit';
import type { PatternAttributes } from './types';

const metadata: BlockModule< PatternAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;
export { metadata, name };

export const settings: BlockModule< PatternAttributes >[ 'settings' ] = {
	edit: PatternEdit,
};

export const init = () => initBlock( { name, metadata, settings } );
