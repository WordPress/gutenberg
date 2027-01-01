import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	switchToBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import { metadata, settings } from '../index';
import * as quote from '../../quote';
import paragraphMetadata from '../../paragraph/block.json';

function toVerse( block: Block ) {
	const [ verse ] = switchToBlockType( block, 'core/verse' )!;
	return verse;
}

function paragraph( attributes: Record< string, unknown > ) {
	return createBlock( 'core/paragraph', attributes );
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
		registerBlockType(
			quote.metadata as BlockConfiguration,
			quote.settings as Partial< BlockConfiguration >
		);
	} );

	afterAll( () => {
		unregisterBlockType( 'core/verse' );
		unregisterBlockType( 'core/paragraph' );
		unregisterBlockType( 'core/quote' );
	} );

	it( 'drops newlines that follow a line break when a Paragraph becomes a Verse', () => {
		const verse = toVerse(
			paragraph( {
				content: richText( 'First<br />\nSecond<br>  \r\nThird' ),
			} )
		);

		expect( String( verse.attributes.content ) ).toBe(
			'First<br>Second<br>Third'
		);
	} );

	it( 'turns other source newlines into spaces when a Paragraph becomes a Verse', () => {
		const verse = toVerse(
			paragraph( { content: richText( 'One long\nsentence<br>\nEnd' ) } )
		);

		expect( String( verse.attributes.content ) ).toBe(
			'One long sentence<br>End'
		);
	} );

	it( 'leaves content without source newlines untouched', () => {
		const content = richText( 'First<br>Second<strong>bold</strong>' );

		expect( toVerse( paragraph( { content } ) ).attributes.content ).toBe(
			content
		);
	} );

	it( 'handles a Paragraph without content', () => {
		expect( () => toVerse( paragraph( {} ) ) ).not.toThrow();
	} );

	it( 'drops source newlines from paragraphs when a Quote becomes a Verse', () => {
		const verse = toVerse(
			createBlock( 'core/quote', {}, [
				paragraph( { content: richText( 'First<br>\nSecond' ) } ),
				paragraph( { content: richText( 'Third\nline' ) } ),
			] )
		);

		expect( String( verse.attributes.content ) ).toBe(
			'First<br>Second<br>Third line'
		);
	} );
} );
