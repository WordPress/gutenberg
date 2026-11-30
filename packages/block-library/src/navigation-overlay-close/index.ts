import { addFilter } from '@wordpress/hooks';
import initBlock from '../utils/init-block';
import { isWithinNavigationOverlay } from '../utils/is-within-overlay';
import edit from './edit';
import metadata from './block.json';
import icon from './icon';
import type { BlockModule } from '../utils/types';
import type { NavigationOverlayCloseAttributes } from './types';

const { name } = metadata;

export { metadata, name };

export const settings: BlockModule< NavigationOverlayCloseAttributes >[ 'settings' ] =
	{
		icon,
		edit,
	};

export const init = () => {
	addFilter(
		'blockEditor.__unstableCanInsertBlockType',
		'core/navigation-overlay-close/restrict-to-overlay-template-parts',
		( canInsert: boolean, blockType: { name: string } ) => {
			if ( blockType.name !== 'core/navigation-overlay-close' ) {
				return canInsert;
			}

			if ( ! canInsert ) {
				return canInsert;
			}

			return isWithinNavigationOverlay();
		}
	);

	return initBlock( {
		name,
		metadata:
			metadata as unknown as BlockModule< NavigationOverlayCloseAttributes >[ 'metadata' ],
		settings,
	} );
};
