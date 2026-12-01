import { heading as icon } from '@wordpress/icons';
import { __, sprintf } from '@wordpress/i18n';
import {
	getBlockType,
	unregisterBlockVariation,
	privateApis as blocksPrivateApis,
} from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import deprecated from './deprecated';
import edit from './edit';
import metadata from './block.json';
import save from './save';
import transforms from './transforms';
import variations from './variations';
import { unlock } from '../lock-unlock';
import type { HeadingAttributes } from './types';

const { editableRootKey } = unlock( blocksPrivateApis );

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< HeadingAttributes >[ 'settings' ] & {
	[ key: symbol ]: boolean;
} = {
	icon,
	// Opt into the editing host behaviour privately, like the paragraph.
	[ editableRootKey ]: true,
	example: {
		attributes: {
			content: __( 'Code is Poetry' ),
			level: 2,
			style: {
				typography: {
					textAlign: 'center',
				},
			},
		},
	},
	__experimentalLabel( attributes, { context } ) {
		const { content, level } = attributes;

		const customName = attributes?.metadata?.name;
		const hasContent =
			( ( content as string | undefined )?.trim().length ?? 0 ) > 0;

		// In the list view, use the block's content as the label.
		// If the content is empty, fall back to the default label.
		if ( context === 'list-view' && ( customName || hasContent ) ) {
			return customName || ( content as string );
		}

		if ( context === 'breadcrumb' && customName ) {
			return customName;
		}

		if ( context === 'accessibility' ) {
			return ! hasContent
				? sprintf(
						/* translators: accessibility text. %s: heading level. */
						__( 'Level %s. Empty.' ),
						String( level )
					)
				: sprintf(
						/* translators: accessibility text. 1: heading level. 2: heading content. */
						__( 'Level %1$s. %2$s' ),
						String( level ),
						( content as string ) ?? ''
					);
		}

		return undefined;
	},
	transforms,
	deprecated,
	merge( attributes, attributesToMerge ) {
		return {
			content:
				( ( attributes.content || '' ) as string ) +
				( ( attributesToMerge.content || '' ) as string ),
		};
	},
	edit,
	save,
	variations,
};

export const init = () => {
	const block = initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< HeadingAttributes >[ 'metadata' ],
		settings,
	} );

	// Unregister heading level variations based on `levelOptions` attribute.
	// This is for backwards compatibility, as extenders can now unregister the
	// variation directly: `wp.blocks.unregisterBlockVariation( 'core/heading', 'h1' )`.
	const levelOptions = getBlockType( name )?.attributes?.levelOptions
		?.default as number[] | undefined;
	if ( levelOptions ) {
		[ 1, 2, 3, 4, 5, 6 ].forEach( ( level ) => {
			if ( ! levelOptions.includes( level ) ) {
				unregisterBlockVariation( name, `h${ level }` );
			}
		} );
	}

	return block;
};
