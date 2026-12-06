import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../../store';
import type { BlockSaveProps, RawBlock } from '../../../types';
import { parseRawBlock, default as parse } from '../';
import {
	registerBlockType,
	unregisterBlockType,
	getBlockTypes,
	setFreeformContentHandlerName,
	setUnregisteredTypeHandlerName,
} from '../../registration';
import { createBlock } from '../../factory';
import serialize from '../../serializer';

const raw = ( block: Partial< RawBlock > ) => block as RawBlock;

describe( 'block parser', () => {
	const defaultBlockSettings = {
		apiVersion: 3,
		attributes: {
			fruit: {
				type: 'string',
			},
		},
		save: ( { attributes }: BlockSaveProps< { fruit?: string } > ) =>
			attributes.fruit || null,
		category: 'text',
		title: 'block title',
	};

	const unknownBlockSettings = {
		apiVersion: 3,
		category: 'text',
		title: 'unknown block',
		attributes: {
			content: {
				type: 'string',
				source: 'html',
			},
		},
		save: ( { attributes }: BlockSaveProps< { content?: string } > ) =>
			attributes.content || null,
	};

	afterEach( () => {
		setFreeformContentHandlerName( '' );
		setUnregisteredTypeHandlerName( '' );
		getBlockTypes().forEach( ( block ) => {
			unregisterBlockType( block.name );
		} );
	} );

	describe( 'parseRawBlock', () => {
		it( 'should apply className block validation fixes', () => {
			registerBlockType( 'core/test-block', {
				...defaultBlockSettings,
				attributes: {
					fruit: {
						type: 'string',
						source: 'text',
						selector: 'div',
					},
				},
				save: ( {
					attributes,
				}: BlockSaveProps< {
					className?: string;
					fruit?: string;
				} > ) => (
					// @ts-expect-error Testing invalid HTML attribute 'class'
					// eslint-disable-next-line react/no-unknown-property
					<div class={ attributes.className }>
						{ attributes.fruit }
					</div>
				),
			} );

			const block = parseRawBlock(
				raw( {
					blockName: 'core/test-block',
					innerHTML:
						'<div class="custom-class another-custom-class">Bananas</div>',
					attrs: { fruit: 'Bananas' },
				} )
			);

			expect( block?.name ).toEqual( 'core/test-block' );
			expect( block?.attributes ).toEqual( {
				fruit: 'Bananas',
				className: 'custom-class another-custom-class',
			} );
		} );

		it( 'should apply aria-label block validation fixes', () => {
			registerBlockType( 'core/test-block', {
				...defaultBlockSettings,
				attributes: {
					fruit: {
						type: 'string',
						source: 'text',
						selector: 'div',
					},
				},
				supports: {
					ariaLabel: true,
				},
				save: ( {
					attributes,
				}: BlockSaveProps< {
					ariaLabel?: string;
					fruit?: string;
				} > ) => (
					<div aria-label={ attributes.ariaLabel }>
						{ attributes.fruit }
					</div>
				),
			} );

			const block = parseRawBlock(
				raw( {
					blockName: 'core/test-block',
					innerHTML: '<div aria-label="custom-label">Bananas</div>',
					attrs: { fruit: 'Bananas' },
				} )
			);

			expect( block?.name ).toEqual( 'core/test-block' );
			expect( block?.attributes ).toEqual( {
				fruit: 'Bananas',
				ariaLabel: 'custom-label',
			} );
		} );

		it( 'should apply anchor block validation fixes', () => {
			registerBlockType( 'core/test-block', {
				...defaultBlockSettings,
				attributes: {
					fruit: {
						type: 'string',
						source: 'text',
						selector: 'div',
					},
				},
				supports: {
					anchor: true,
				},
				save: ( {
					attributes,
				}: BlockSaveProps< { anchor?: string; fruit?: string } > ) => (
					<div id={ attributes.anchor }>{ attributes.fruit }</div>
				),
			} );

			const block = parseRawBlock(
				raw( {
					blockName: 'core/test-block',
					innerHTML: '<div id="custom-anchor">Bananas</div>',
					attrs: { fruit: 'Bananas' },
				} )
			);

			expect( block?.name ).toEqual( 'core/test-block' );
			expect( block?.attributes ).toEqual( {
				fruit: 'Bananas',
				anchor: 'custom-anchor',
			} );
		} );

		it( 'should create the requested block if it exists', () => {
			registerBlockType( 'core/test-block', defaultBlockSettings );

			const block = parseRawBlock(
				raw( {
					blockName: 'core/test-block',
					innerHTML: 'Bananas',
					attrs: { fruit: 'Bananas' },
				} )
			);
			expect( block?.name ).toEqual( 'core/test-block' );
			expect( block?.attributes ).toEqual( { fruit: 'Bananas' } );
		} );

		it( 'should create the requested block with no attributes if it exists', () => {
			registerBlockType( 'core/test-block', defaultBlockSettings );

			const block = parseRawBlock(
				raw( {
					blockName: 'core/test-block',
					innerHTML: '',
				} )
			);
			expect( block?.name ).toEqual( 'core/test-block' );
			expect( block?.attributes ).toEqual( {} );
		} );

		it( 'should fall back to the unregistered type handler for unregistered blocks if present', () => {
			registerBlockType(
				'core/unregistered-block',
				unknownBlockSettings
			);
			setUnregisteredTypeHandlerName( 'core/unregistered-block' );

			const block = parseRawBlock(
				raw( {
					blockName: 'core/test-block',
					innerHTML: 'Bananas',
					attrs: { fruit: 'Bananas' },
				} )
			);
			expect( block?.name ).toBe( 'core/unregistered-block' );
			expect(
				( block?.attributes as Record< string, string > ).content
			).toContain( 'wp:test-block' );
		} );

		it( 'should fall back to the freeform content handler if block type not specified', () => {
			registerBlockType( 'core/freeform', unknownBlockSettings );
			setFreeformContentHandlerName( 'core/freeform' );

			const block = parseRawBlock(
				raw( {
					innerHTML: 'content',
				} )
			);
			expect( block?.name ).toEqual( 'core/freeform' );
			expect( block?.attributes ).toEqual( {
				content: '<p>content</p>',
			} );
		} );

		it( 'skips adding paragraph tags if freeform block is set to core/html', () => {
			registerBlockType( 'core/html', unknownBlockSettings );
			setFreeformContentHandlerName( 'core/html' );

			const block = parseRawBlock(
				raw( {
					innerHTML: 'content',
				} )
			);
			expect( block?.name ).toEqual( 'core/html' );
			expect( block?.attributes ).toEqual( { content: 'content' } );
		} );

		it( 'skips adding paragraph tags if __unstableSkipAutop is passed as an option', () => {
			registerBlockType( 'core/freeform', unknownBlockSettings );
			setFreeformContentHandlerName( 'core/freeform' );

			const block = parseRawBlock(
				raw( {
					innerHTML: 'content',
				} ),
				{
					__unstableSkipAutop: true,
				}
			);
			expect( block?.name ).toEqual( 'core/freeform' );
			expect( block?.attributes ).toEqual( { content: 'content' } );
		} );

		it( 'should not create a block if no unknown type handler', () => {
			const block = parseRawBlock(
				raw( {
					blockName: 'core/test-block',
					innerHTML: '',
				} )
			);
			expect( block ).toBeUndefined();
		} );
		describe( 'fall back to an older version of the block if the current one is invalid', () => {
			beforeEach( () => {
				registerBlockType( 'core/test-block', {
					...defaultBlockSettings,
					attributes: {
						fruit: {
							type: 'string',
							source: 'text',
							selector: 'div',
						},
					},
					save: ( {
						attributes,
					}: BlockSaveProps< { fruit?: string } > ) => (
						<div>{ attributes.fruit }</div>
					),
					deprecated: [
						{
							attributes: {
								fruit: {
									type: 'string',
									source: 'text',
									selector: 'span',
								},
							},
							save: ( {
								attributes,
							}: BlockSaveProps< { fruit?: string } > ) => (
								<span>{ attributes.fruit }</span>
							),
							migrate: ( attributes: { fruit?: string } ) => ( {
								fruit: 'Big ' + attributes.fruit,
							} ),
						},
					],
				} );
			} );
			it( 'handle deprecation and log', () => {
				const block = parseRawBlock(
					raw( {
						blockName: 'core/test-block',
						innerHTML: '<span>Bananas</span>',
						attrs: { fruit: 'Bananas' },
					} )
				);
				expect( block?.name ).toEqual( 'core/test-block' );
				expect( block?.attributes ).toEqual( {
					fruit: 'Big Bananas',
				} );
				expect( block?.isValid ).toBe( true );
				expect( console ).toHaveInformed();
				expect( console ).toHaveLoggedWith(
					'Updated Block: %s',
					'core/test-block'
				);
			} );
			it( 'handle deprecation but not log', () => {
				const block = parseRawBlock(
					raw( {
						blockName: 'core/test-block',
						innerHTML: '<span>Bananas</span>',
						attrs: { fruit: 'Bananas' },
					} ),
					{ __unstableSkipMigrationLogs: true }
				);
				expect( block?.name ).toEqual( 'core/test-block' );
				expect( block?.attributes ).toEqual( {
					fruit: 'Big Bananas',
				} );
				expect( block?.isValid ).toBe( true );
				expect( console ).not.toHaveInformed();
			} );
		} );
	} );

	describe( 'parse', () => {
		// Run the test cases using the PegJS defined parser.
		it( 'should parse the post content, including block attributes', () => {
			registerBlockType( 'core/test-block', {
				apiVersion: 3,
				attributes: {
					content: {
						type: 'string',
						source: 'text',
					},
					smoked: { type: 'string' },
					url: { type: 'string' },
					chicken: { type: 'string' },
				},
				save: ( {
					attributes,
				}: BlockSaveProps< Record< string, unknown > > ) =>
					( attributes.content as string ) ?? null,
				category: 'text',
				title: 'test block',
			} );

			const parsed = parse(
				`<!-- wp:core/test-block {"smoked":"yes","url":"http://google.com","chicken":"ribs & 'wings'"} -->` +
					'Brisket' +
					'<!-- /wp:core/test-block -->'
			);

			expect( parsed ).toHaveLength( 1 );
			expect( parsed[ 0 ].name ).toBe( 'core/test-block' );
			expect( parsed[ 0 ].attributes ).toEqual( {
				content: 'Brisket',
				smoked: 'yes',
				url: 'http://google.com',
				chicken: "ribs & 'wings'",
			} );
			expect( typeof parsed[ 0 ].clientId ).toBe( 'string' );
		} );

		it( 'should parse empty post content', () => {
			const parsed = parse( '' );

			expect( parsed ).toEqual( [] );
		} );

		it( 'should parse the post content, ignoring unknown blocks', () => {
			registerBlockType( 'core/test-block', {
				apiVersion: 3,
				attributes: {
					content: {
						type: 'string',
						source: 'text',
					},
				},
				save: ( {
					attributes,
				}: BlockSaveProps< Record< string, unknown > > ) =>
					( attributes.content as string ) ?? null,
				category: 'text',
				title: 'test block',
			} );

			const parsed = parse(
				'<!-- wp:core/test-block -->\nRibs\n<!-- /wp:core/test-block -->' +
					'<p>Broccoli</p>' +
					'<!-- wp:core/unknown-block -->Ribs<!-- /wp:core/unknown-block -->'
			);

			expect( parsed ).toHaveLength( 1 );
			expect( parsed[ 0 ].name ).toBe( 'core/test-block' );
			expect( parsed[ 0 ].attributes ).toEqual( {
				content: 'Ribs',
			} );
			expect( typeof parsed[ 0 ].clientId ).toBe( 'string' );
		} );

		it( 'should add the core namespace to un-namespaced blocks', () => {
			registerBlockType( 'core/test-block', defaultBlockSettings );

			const parsed = parse(
				'<!-- wp:test-block {"fruit":"Bananas"} -->\nBananas\n<!-- /wp:test-block -->'
			);

			expect( parsed ).toHaveLength( 1 );
			expect( parsed[ 0 ].name ).toBe( 'core/test-block' );
		} );

		it( 'should ignore blocks with a bad namespace', () => {
			registerBlockType( 'core/test-block', defaultBlockSettings );

			setFreeformContentHandlerName( 'core/unknown-block' );
			setUnregisteredTypeHandlerName( 'core/unknown-block' );

			const parsed = parse(
				'<!-- wp:test-block {"fruit":"Bananas"} -->\nBananas\n<!-- /wp:test-block -->' +
					'<p>Broccoli</p>' +
					'<!-- wp:core/unknown/block -->Ribs<!-- /wp:core/unknown/block -->'
			);
			expect( parsed ).toHaveLength( 1 );
			expect( parsed[ 0 ].name ).toBe( 'core/test-block' );
		} );

		it( 'should parse the post content, using unknown block handler', () => {
			registerBlockType( 'core/test-block', defaultBlockSettings );
			registerBlockType( 'core/unknown-block', unknownBlockSettings );

			setFreeformContentHandlerName( 'core/unknown-block' );

			const parsed = parse(
				'<!-- wp:test-block {"fruit":"Bananas"} -->\nBananas\n<!-- /wp:test-block -->' +
					'<p>Broccoli</p>' +
					'<!-- wp:core/unknown-block -->Ribs<!-- /wp:core/unknown-block -->'
			);

			expect( parsed ).toHaveLength( 3 );
			expect( parsed.map( ( { name } ) => name ) ).toEqual( [
				'core/test-block',
				'core/unknown-block',
				'core/unknown-block',
			] );
		} );

		it( 'should parse the post content, including raw HTML at each end', () => {
			registerBlockType( 'core/test-block', defaultBlockSettings );
			registerBlockType( 'core/unknown-block', unknownBlockSettings );

			setFreeformContentHandlerName( 'core/unknown-block' );

			const parsed = parse(
				'<p>Cauliflower</p>' +
					'<!-- wp:test-block {"fruit":"Bananas"} -->\nBananas\n<!-- /wp:test-block -->' +
					'\n<p>Broccoli</p>\n' +
					'<!-- wp:test-block {"fruit":"Bananas"} -->\nBananas\n<!-- /wp:test-block -->' +
					'<p>Romanesco</p>'
			);

			expect( parsed ).toHaveLength( 5 );
			expect( parsed.map( ( { name } ) => name ) ).toEqual( [
				'core/unknown-block',
				'core/test-block',
				'core/unknown-block',
				'core/test-block',
				'core/unknown-block',
			] );
			expect( parsed[ 0 ].attributes.content ).toEqual(
				'<p>Cauliflower</p>'
			);
			expect( parsed[ 2 ].attributes.content ).toEqual(
				'<p>Broccoli</p>'
			);
			expect( parsed[ 4 ].attributes.content ).toEqual(
				'<p>Romanesco</p>'
			);
		} );

		it( 'should parse blocks with empty content', () => {
			registerBlockType( 'core/test-block', defaultBlockSettings );
			const parsed = parse(
				'<!-- wp:core/test-block --><!-- /wp:core/test-block -->'
			);

			expect( parsed ).toHaveLength( 1 );
			expect( parsed.map( ( { name } ) => name ) ).toEqual( [
				'core/test-block',
			] );
		} );

		it( 'should parse void blocks', () => {
			registerBlockType( 'core/test-block', defaultBlockSettings );
			registerBlockType( 'core/void-block', defaultBlockSettings );
			const parsed = parse(
				'<!-- wp:core/test-block --><!-- /wp:core/test-block -->' +
					'<!-- wp:core/void-block /-->'
			);

			expect( parsed ).toHaveLength( 2 );
			expect( parsed.map( ( { name } ) => name ) ).toEqual( [
				'core/test-block',
				'core/void-block',
			] );
		} );

		it( 'should parse with unicode escaped returned to original representation', () => {
			registerBlockType( 'core/code', {
				apiVersion: 3,
				category: 'text',
				title: 'Code Block',
				attributes: {
					content: {
						type: 'string',
					},
				},
				save: ( {
					attributes,
				}: BlockSaveProps< Record< string, unknown > > ) =>
					( attributes.content as string ) ?? null,
			} );

			const content = '$foo = "My "escaped" text.";';
			const block = createBlock( 'core/code', { content } );
			const serialized = serialize( block );
			const parsed = parse( serialized );
			expect( parsed[ 0 ].attributes.content ).toBe( content );
		} );
	} );

	describe( 'Custom HTML block static inner content', () => {
		const htmlBlockSettings = {
			apiVersion: 3,
			category: 'text',
			title: 'Custom HTML',
			attributes: {},
			save: () => null,
		};

		const innerBlockSettings = {
			apiVersion: 3,
			category: 'text',
			title: 'inner block',
			attributes: {
				content: {
					type: 'string',
					source: 'html',
				},
			},
			save: ( { attributes }: BlockSaveProps< { content?: string } > ) =>
				attributes.content || null,
		};

		it( 'should retain innerContent and mark the block valid', () => {
			registerBlockType( 'core/html', htmlBlockSettings );
			registerBlockType( 'core/inner', innerBlockSettings );

			const [ block ] = parse(
				'<!-- wp:html -->\n' +
					'<div><!-- wp:inner -->\nBananas\n<!-- /wp:inner --></div>\n' +
					'<!-- /wp:html -->'
			);

			expect( block.name ).toBe( 'core/html' );
			expect( block.isValid ).toBe( true );
			expect( block.innerContent ).toEqual( [
				'\n<div>',
				null,
				'</div>\n',
			] );
			expect( block.innerBlocks ).toHaveLength( 1 );
			expect( block.innerBlocks[ 0 ].name ).toBe( 'core/inner' );
			expect( block.innerBlocks[ 0 ].attributes.content ).toBe(
				'Bananas'
			);
		} );

		it( 'should serialize parsed static HTML interleaved with inner blocks back to identical markup', () => {
			registerBlockType( 'core/html', htmlBlockSettings );
			registerBlockType( 'core/inner', innerBlockSettings );

			const content =
				'<!-- wp:html -->\n' +
				'<div class="banner"><h1>Static</h1><!-- wp:inner -->\n' +
				'Editable\n' +
				'<!-- /wp:inner --><footer>Footer</footer></div>\n' +
				'<!-- /wp:html -->';

			expect( serialize( parse( content ) ) ).toBe( content );
		} );

		it( 'should serialize parsed static HTML without inner blocks back to identical markup', () => {
			registerBlockType( 'core/html', htmlBlockSettings );

			const content =
				'<!-- wp:html -->\n' +
				'<h1>Some HTML code</h1>\n' +
				'<div>This is a div</div>\n' +
				'<!-- /wp:html -->';

			expect( serialize( parse( content ) ) ).toBe( content );
		} );

		it( 'should retain custom attributes through a Custom HTML fallback save and reload', () => {
			registerBlockType( 'core/html', {
				...htmlBlockSettings,
				attributes: {
					customAttribute: { type: 'string' },
				},
			} );
			setFreeformContentHandlerName( 'core/html' );
			const content =
				'<!-- wp:html {"customAttribute":"Widget setting"} -->\n' +
				'<p>Widget content</p>\n<!-- /wp:html -->';
			const saved = serialize( parse( content ) );
			const [ reloaded ] = parse( saved );

			expect( reloaded.attributes.customAttribute ).toBe(
				'Widget setting'
			);
			expect( serialize( reloaded ) ).toBe( content );
		} );
	} );
} );
