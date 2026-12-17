import { describe, expect, it } from 'vitest';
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
