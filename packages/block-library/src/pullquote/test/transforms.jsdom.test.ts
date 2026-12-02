import { describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	switchToBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import { metadata, settings } from '../index';
import paragraphMetadata from '../../paragraph/block.json';

describe( 'Pullquote transforms', () => {
	it( 'keeps the first anchor when Paragraphs become a Pullquote', () => {
		registerBlockType(
			metadata as unknown as BlockConfiguration,
			settings as unknown as Partial< BlockConfiguration >
		);
		registerBlockType( paragraphMetadata as unknown as BlockConfiguration, {
			edit: () => null,
		} );

		const [ pullquote ] = switchToBlockType(
			[
				createBlock( 'core/paragraph', { content: 'A', anchor: 'a' } ),
				createBlock( 'core/paragraph', { content: 'B', anchor: 'b' } ),
			],
			'core/pullquote'
		)!;

		expect( pullquote.attributes.anchor ).toBe( 'a' );
	} );
} );
