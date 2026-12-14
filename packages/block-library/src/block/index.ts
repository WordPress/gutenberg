import { symbol as icon } from '@wordpress/icons';
import { store as coreStore } from '@wordpress/core-data';
import { select } from '@wordpress/data';
import { decodeEntities } from '@wordpress/html-entities';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import deprecated from './deprecated';
import { saveSlotFills as save } from '../utils/slot-fills-block';
import type { BlockAttributes } from './types';

const metadata: BlockModule< BlockAttributes >[ 'metadata' ] = blockJson;
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< BlockAttributes >[ 'settings' ] = {
	deprecated,
	edit,
	save,
	icon,
	label: ( { ref } ) => {
		if ( ! ref ) {
			return;
		}

		const { hasEntityRecord, getEditedEntityRecord, getEntityRecord } =
			select( coreStore );
		// Match the block's edit component: use the `edit` record only once
		// it's loaded, so reading the label doesn't request it.
		const title = hasEntityRecord( 'postType', 'wp_block', ref )
			? (
					getEditedEntityRecord( 'postType', 'wp_block', ref ) as
						{ title?: string } | undefined
				 )?.title
			: (
					getEntityRecord( 'postType', 'wp_block', ref, {
						context: 'view',
					} ) as { title?: { raw?: string } } | undefined
				 )?.title?.raw;
		if ( ! title ) {
			return;
		}

		return decodeEntities( title );
	},
};

export const init = () => initBlock( { name, metadata, settings } );
