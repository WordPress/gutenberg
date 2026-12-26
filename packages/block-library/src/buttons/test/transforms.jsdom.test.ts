import { describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	switchToBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import { metadata, settings } from '../index';
import buttonMetadata from '../../button/block.json';
import paragraphMetadata from '../../paragraph/block.json';
import transforms from '../transforms';

const isMatch = transforms!
	.from!.filter(
		( transform ) =>
			transform.type === 'block' && transform.isMultiBlock === true
	)
	.find( ( { blocks } ) => blocks.includes( 'core/paragraph' ) )!.isMatch!;

const paragraphWithFootnote = {
	content:
		'Plans start at $5.<sup data-fn="fn-1" class="fn"><a href="#fn-1" id="fn-1-link">1</a></sup>',
};
const paragraphWithoutFootnote = { content: 'Learn more' };

describe( 'Paragraph to Buttons transform', () => {
	it( 'preserves the link target and rel when converting a paragraph to a button', () => {
		registerBlockType( paragraphMetadata as BlockConfiguration, {
			edit: () => null,
		} );
		registerBlockType( buttonMetadata as BlockConfiguration, {
			edit: () => null,
		} );
		registerBlockType(
			metadata as BlockConfiguration,
			settings as Partial< BlockConfiguration >
		);

		const paragraph = createBlock( 'core/paragraph', {
			content:
				'<a href="https://example.com" target="_blank" rel="nofollow noopener">Learn more</a>',
		} );
		const [ buttons ] = switchToBlockType( paragraph, 'core/buttons' )!;

		expect( buttons.innerBlocks[ 0 ].attributes ).toMatchObject( {
			url: 'https://example.com',
			linkTarget: '_blank',
			rel: 'nofollow noopener',
		} );
	} );

	it( 'does not offer Buttons for a paragraph with a footnote', () => {
		expect( isMatch( [ paragraphWithFootnote ], [] ) ).toBe( false );
	} );

	it.each( [
		[ [ paragraphWithFootnote, paragraphWithoutFootnote ] ],
		[ [ paragraphWithoutFootnote, paragraphWithFootnote ] ],
	] )(
		'does not offer Buttons when a selected paragraph has a footnote (%#)',
		( paragraphs ) => {
			expect( isMatch( paragraphs, [] ) ).toBe( false );
		}
	);

	it( 'offers Buttons for short paragraphs without footnotes', () => {
		expect(
			isMatch(
				[
					paragraphWithoutFootnote,
					{ content: '<a href="https://example.com">View plans</a>' },
				],
				[]
			)
		).toBe( true );
	} );
} );
