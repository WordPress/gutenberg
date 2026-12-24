import { RawHTML } from '@wordpress/element';
import type { BlockSaveProps } from '@wordpress/blocks';
import type { FreeformAttributes } from './types';

export default function save( {
	attributes,
}: BlockSaveProps< FreeformAttributes > ) {
	const { content } = attributes;

	return <RawHTML>{ content as string }</RawHTML>;
}
