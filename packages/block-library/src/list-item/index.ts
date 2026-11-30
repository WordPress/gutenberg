import { listItem as icon } from '@wordpress/icons';
import { privateApis } from '@wordpress/block-editor';
import { privateApis as blocksPrivateApis } from '@wordpress/blocks';
import initBlock from '../utils/init-block';
import type { BlockModule } from '../utils/types';
import metadata from './block.json';
import edit from './edit';
import save from './save';
import transforms from './transforms';
import { unlock } from '../lock-unlock';
import type { ListItemAttributes } from './types';

const { editableRootKey } = unlock( blocksPrivateApis );

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< ListItemAttributes >[ 'settings' ] = {
	icon,
	// Opt into the editing host behaviour privately, like the paragraph.
	[ editableRootKey ]: true,
	edit,
	save,
	merge( attributes, attributesToMerge ) {
		return {
			...attributes,
			content:
				( attributes.content as string ) +
				( attributesToMerge.content as string ),
		};
	},
	transforms,
	[ unlock( privateApis ).requiresWrapperOnCopy ]: true,
	__experimentalLabel( attributes, { context } ) {
		const { content } = attributes;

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

		return undefined;
	},
};

export const init = () =>
	initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< ListItemAttributes >[ 'metadata' ],
		settings,
	} );
