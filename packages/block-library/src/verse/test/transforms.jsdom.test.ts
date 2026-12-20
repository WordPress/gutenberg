import { describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	switchToBlockType,
} from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import type { BlockConfiguration } from '@wordpress/blocks';
import { metadata, settings } from '../index';
import paragraphMetadata from '../../paragraph/block.json';

describe( 'Verse transforms', () => {
	it( 'drops newlines that follow a line break when a Paragraph becomes a Verse', () => {
		registerBlockType(
			metadata as BlockConfiguration,
			settings as Partial< BlockConfiguration >
		);
		registerBlockType( paragraphMetadata as BlockConfiguration, {
			edit: () => null,
		} );

		const element = document.createElement( 'p' );
		element.innerHTML = 'First<br />\nSecond<br>  \r\nThird';

		const [ verse ] = switchToBlockType(
			createBlock( 'core/paragraph', {
				content: RichTextData.fromHTMLElement( element ),
			} ),
			'core/verse'
		)!;

		expect( String( verse.attributes.content ) ).toBe(
			'First<br>Second<br>Third'
		);
	} );
} );
