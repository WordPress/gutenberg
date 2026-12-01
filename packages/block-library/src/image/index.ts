import { __ } from '@wordpress/i18n';
import { image as icon } from '@wordpress/icons';
import type { BlockConfiguration } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import metadata from './block.json';
import save from './save';
import transforms from './transforms';
import type { ImageAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< ImageAttributes >[ 'settings' ] = {
	icon,
	example: {
		attributes: {
			sizeSlug: 'large',
			url: 'https://s.w.org/images/core/5.3/MtBlanc1.jpg',
			// translators: Caption accompanying an image of the Mont Blanc, which serves as an example for the Image block.
			caption: __( 'Mont Blanc appears—still, snowy, and serene.' ),
		},
	},
	__experimentalLabel( attributes, { context } ) {
		const customName = attributes?.metadata?.name;

		if (
			( context === 'list-view' || context === 'breadcrumb' ) &&
			customName
		) {
			return customName;
		}

		if ( context === 'accessibility' ) {
			const { caption, alt, url } = attributes;

			if ( ! url ) {
				return __( 'Empty' );
			}

			if ( ! alt ) {
				return ( caption as string ) || '';
			}

			// This is intended to be read by a screen reader.
			// A period simply means a pause, no need to translate it.
			return alt + ( caption ? '. ' + caption : '' );
		}
		return undefined;
	},
	getEditWrapperProps( attributes ) {
		return {
			'data-align': attributes.align,
		} as Record< string, string | number | boolean >;
	},
	transforms,
	edit,
	save,
	deprecated:
		deprecated as BlockConfiguration< ImageAttributes >[ 'deprecated' ],
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< ImageAttributes >[ 'metadata' ],
		settings,
	} );
