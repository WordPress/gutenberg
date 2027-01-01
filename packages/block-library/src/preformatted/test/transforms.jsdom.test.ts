import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	switchToBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import type { BlockConfiguration } from '@wordpress/blocks';
import { metadata, settings } from '../index';
import paragraphMetadata from '../../paragraph/block.json';

function richText( html: string ) {
	const element = document.createElement( 'p' );
	element.innerHTML = html;
	return RichTextData.fromHTMLElement( element );
}

describe( 'Preformatted transforms', () => {
	beforeAll( () => {
		registerBlockType(
			metadata as BlockConfiguration,
			settings as Partial< BlockConfiguration >
		);
		registerBlockType( paragraphMetadata as BlockConfiguration, {
			edit: () => null,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( 'core/preformatted' );
		unregisterBlockType( 'core/paragraph' );
	} );

	it( 'drops source newlines when a Paragraph becomes Preformatted', () => {
		const [ block ] = switchToBlockType(
			createBlock( 'core/paragraph', {
				content: richText( 'First<br>\nSecond\nline' ),
				anchor: 'poem',
			} ),
			'core/preformatted'
		)!;

		expect( String( block.attributes.content ) ).toBe(
			'First<br>Second line'
		);
		expect( block.attributes.anchor ).toBe( 'poem' );
	} );
} );
