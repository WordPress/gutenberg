import { describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	switchToBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import { metadata, settings } from '../index';
import listItemMetadata from '../../list-item/block.json';
import paragraphMetadata from '../../paragraph/block.json';

describe( 'List transforms', () => {
	it( 'keeps the first anchor when Paragraphs become a List', () => {
		registerBlockType(
			metadata as BlockConfiguration,
			settings as Partial< BlockConfiguration >
		);
		registerBlockType( listItemMetadata as BlockConfiguration, {
			edit: () => null,
		} );
		registerBlockType( paragraphMetadata as BlockConfiguration, {
			edit: () => null,
		} );

		const [ list ] = switchToBlockType(
			[
				createBlock( 'core/paragraph', { content: 'A', anchor: 'a' } ),
				createBlock( 'core/paragraph', { content: 'B', anchor: 'b' } ),
			],
			'core/list'
		)!;

		expect( list.attributes.anchor ).toBe( 'a' );
	} );
} );
