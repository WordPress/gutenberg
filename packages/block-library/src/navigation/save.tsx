import { InnerBlocks } from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import type { NavigationMenuBlockAttributes } from './types';

export default function save( {
	attributes,
}: BlockSaveProps< NavigationMenuBlockAttributes > ) {
	if ( attributes.ref && attributes.controlled !== false ) {
		// Avoid rendering inner blocks when a ref is defined.
		// When this id is defined the inner blocks are loaded from the
		// `wp_navigation` entity rather than the hard-coded block html.
		return;
	}
	return <InnerBlocks.Content />;
}
