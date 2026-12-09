import type { BlockSaveProps } from '@wordpress/blocks';
import { RawHTML } from '@wordpress/element';
import type { ShortcodeAttributes } from './types';

export default function save( {
	attributes,
}: BlockSaveProps< ShortcodeAttributes > ) {
	return <RawHTML>{ attributes.text! }</RawHTML>;
}
