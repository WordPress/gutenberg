import { serialize } from '@wordpress/blocks';
import type { BlockSaveProps } from '@wordpress/blocks';
import { RawHTML } from '@wordpress/element';
import { createOverrideBlocks } from '../utils/inner-blocks-overrides';
import type { TemplatePartAttributes } from './types';

/**
 * A template part's own blocks aren't saved in the template. What is saved
 * is one Override block for each Group of the template part whose inner
 * blocks this block overrides. In the editor, the overrides are held in the
 * `content` attribute, which isn't saved itself.
 *
 * @param props            The block's props.
 * @param props.attributes The block's attributes.
 * @return The Override blocks, serialized, or nothing.
 */
export default function save( {
	attributes,
}: BlockSaveProps< TemplatePartAttributes > ) {
	const overrideBlocks = createOverrideBlocks( attributes.content );
	if ( ! overrideBlocks.length ) {
		return null;
	}
	return <RawHTML>{ serialize( overrideBlocks ) }</RawHTML>;
}
