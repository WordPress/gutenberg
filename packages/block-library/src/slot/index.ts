import { blockDefault as icon } from '@wordpress/icons';
import { __ } from '@wordpress/i18n';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import blockJson from './block.json';
import edit from './edit';
import save from './save';
import type { SlotAttributes } from './types';

const metadata = blockJson as BlockModule< SlotAttributes >[ 'metadata' ];
const { name } = blockJson;

export { metadata, name };

export const settings: BlockModule< SlotAttributes >[ 'settings' ] = {
	icon,
	edit,
	save,
	label: ( { name: slotName }: SlotAttributes ) => slotName,
	// A new Slot gets a name, so it can be filled straight away.
	variations: [
		{
			name: 'slot',
			title: __( 'Slot' ),
			attributes: { name: __( 'Content' ) },
			isDefault: true,
			scope: [ 'inserter', 'transform' ],
		},
	],
};

export const init = () => initBlock( { name, metadata, settings } );
