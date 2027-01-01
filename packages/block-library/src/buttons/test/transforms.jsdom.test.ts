import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
	createBlock,
	getBlockTypes,
	parse,
	registerBlockType,
	serialize,
	switchToBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import { resetLocaleData } from '@wordpress/i18n';
import { init as initButton } from '../../button';
import { init as initButtons } from '../';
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

beforeAll( () => {
	initButton();
	initButtons();
} );

afterEach( () => resetLocaleData() );

afterAll( () => {
	getBlockTypes().forEach( ( { name } ) => unregisterBlockType( name ) );
} );

describe( 'Paragraph to Buttons transform', () => {
	it( 'preserves the link target and rel when converting a paragraph to a button', () => {
		registerBlockType( paragraphMetadata as BlockConfiguration, {
			edit: () => null,
		} );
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

describe( 'Button to Buttons transform', () => {
	// Parses the markup of old buttons, which had their own alignment.
	function transformOldButtons(
		...buttons: { align?: string; className?: string }[]
	) {
		const blocks = parse(
			buttons
				.map( ( { align, className } ) => {
					const attributes = JSON.stringify( { align, className } );
					const classes = [
						'wp-block-button',
						align && `align${ align }`,
						className,
					]
						.filter( Boolean )
						.join( ' ' );
					return `<!-- wp:button ${ attributes } --><div class="${ classes }"><a class="wp-block-button__link">Contact</a></div><!-- /wp:button -->`;
				} )
				.join( '' ),
			{ __unstableSkipMigrationLogs: true }
		);
		return switchToBlockType( blocks, 'core/buttons' )![ 0 ];
	}

	it.each( [ 'left', 'center', 'right' ] )(
		'moves the %s alignment to the wrapper',
		( align ) => {
			const block = transformOldButtons( { align } );

			expect( block.attributes.layout ).toEqual( {
				type: 'flex',
				justifyContent: align,
			} );
			expect( serialize( block ) ).toBe(
				`<!-- wp:buttons {"layout":{"type":"flex","justifyContent":"${ align }"}} -->
<div class="wp-block-buttons"><!-- wp:button -->
<div class="wp-block-button"><a class="wp-block-button__link wp-element-button">Contact</a></div>
<!-- /wp:button --></div>
<!-- /wp:buttons -->`
			);
		}
	);

	it.each( [
		[ 'left', 'right' ],
		[ 'center', 'center' ],
		[ 'right', 'left' ],
	] )(
		'moves the %s alignment to the "%s" justification in a right-to-left language',
		( align, justifyContent ) => {
			resetLocaleData( { 'text direction\u0004ltr': [ 'rtl' ] } );
			const block = transformOldButtons( { align } );

			expect( block.attributes.layout ).toEqual( {
				type: 'flex',
				justifyContent,
			} );
		}
	);

	it( 'keeps the other class names of the button', () => {
		const block = transformOldButtons( {
			align: 'right',
			className: 'is-style-outline alignright-custom',
		} );

		expect( block.attributes.layout ).toMatchObject( {
			justifyContent: 'right',
		} );
		expect( block.innerBlocks[ 0 ].attributes.className ).toBe(
			'is-style-outline alignright-custom'
		);
	} );

	it( 'moves an alignment that all buttons share', () => {
		const block = transformOldButtons(
			{ align: 'center' },
			{ align: 'center' }
		);

		expect( block.attributes.layout ).toMatchObject( {
			justifyContent: 'center',
		} );
	} );

	it( 'uses the default alignment when the buttons differ', () => {
		const block = transformOldButtons( { align: 'center' }, {} );

		expect( block.attributes.layout ).toBeUndefined();
		expect(
			block.innerBlocks.map( ( { attributes } ) => attributes.className )
		).toEqual( [ undefined, undefined ] );
	} );

	it( 'does not change a button without an alignment', () => {
		const block = transformOldButtons( { className: 'is-style-outline' } );

		expect( block.attributes.layout ).toBeUndefined();
		expect( block.innerBlocks[ 0 ].attributes.className ).toBe(
			'is-style-outline'
		);
	} );
} );
