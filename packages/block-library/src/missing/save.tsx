import type { BlockSaveProps } from '@wordpress/blocks';
import { RawHTML } from '@wordpress/element';
import type { MissingAttributes } from './types';

export default function save( {
	attributes,
}: BlockSaveProps< MissingAttributes > ) {
	// Preserve the missing block's content.
	return <RawHTML>{ attributes.originalContent! }</RawHTML>;
}
