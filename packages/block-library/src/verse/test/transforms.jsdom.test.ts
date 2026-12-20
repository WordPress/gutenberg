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

function toVerse( attributes: Record< string, unknown > ) {
	const [ verse ] = switchToBlockType(
		createBlock( 'core/paragraph', attributes ),
		'core/verse'
	)!;
	return verse;
}

function richText( html: string ) {
	const element = document.createElement( 'p' );
	element.innerHTML = html;
	return RichTextData.fromHTMLElement( element );
}

describe( 'Verse transforms', () => {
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
		unregisterBlockType( 'core/verse' );
		unregisterBlockType( 'core/paragraph' );
	} );

	it( 'drops newlines that follow a line break when a Paragraph becomes a Verse', () => {
		const verse = toVerse( {
			content: richText( 'First<br />\nSecond<br>  \r\nThird' ),
		} );

		expect( String( verse.attributes.content ) ).toBe(
			'First<br>Second<br>Third'
		);
	} );

	it( 'leaves content without newlines after a line break untouched', () => {
		const content = richText( 'First<br>Second<strong>bold</strong>' );

		expect( toVerse( { content } ).attributes.content ).toBe( content );
	} );

	it( 'handles a Paragraph without content', () => {
		expect( () => toVerse( {} ) ).not.toThrow();
	} );
} );
