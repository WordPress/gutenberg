import { __ } from '@wordpress/i18n';
import { button as icon } from '@wordpress/icons';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import metadata from './block.json';
import save from './save';
import type { ButtonAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< ButtonAttributes >[ 'settings' ] = {
	icon,
	example: {
		attributes: {
			className: 'is-style-fill',
			text: __( 'Call to action' ),
		},
	},
	edit,
	save,
	deprecated,
	merge: ( a, { text = '' } ) => ( {
		...a,
		text: ( a.text || '' ) + ( text as string ),
	} ),
	__experimentalLabel( attributes, { context } ) {
		const { text } = attributes;

		const customName = attributes?.metadata?.name;
		const hasContent =
			( ( text as string | undefined )?.trim().length ?? 0 ) > 0;

		// In the list view, use the block's text as the label.
		// If the text is empty, fall back to the default label.
		if ( context === 'list-view' && ( customName || hasContent ) ) {
			return customName || ( text as string );
		}

		if ( context === 'breadcrumb' && customName ) {
			return customName;
		}

		return undefined;
	},
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< ButtonAttributes >[ 'metadata' ],
		settings,
	} );
