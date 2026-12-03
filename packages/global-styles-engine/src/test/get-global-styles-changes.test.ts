import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
	registerBlockType,
	unregisterBlockType,
	getBlockTypes,
} from '@wordpress/blocks';
import getGlobalStylesChanges, {
	getGlobalStylesChangelist,
	getGlobalStylesChangeGroups,
} from '../utils/get-global-styles-changes';

describe( 'getGlobalStylesChanges and utils', () => {
	const next = {
		styles: {
			background: {
				backgroundImage: {
					url: 'https://example.com/image.jpg',
				},
				backgroundSize: 'contain',
				backgroundPosition: '30% 30%',
				backgroundRepeat: 'no-repeat',
			},
			typography: {
				fontSize: 'var(--wp--preset--font-size--potato)',
				fontStyle: 'normal',
				fontWeight: '600',
				lineHeight: '1.85',
				fontFamily: 'var(--wp--preset--font-family--asparagus)',
			},
			spacing: {
				padding: {
					top: '36px',
					right: '89px',
					bottom: '133px',
					left: 'var(--wp--preset--spacing--20)',
				},
				blockGap: '114px',
			},
			elements: {
				heading: {
					typography: {
						letterSpacing: '37px',
					},
				},
				h3: {
					typography: {
						lineHeight: '1.2',
					},
				},
				caption: {
					color: {
						text: 'var(--wp--preset--color--pineapple)',
					},
				},
			},
			color: {
				text: 'var(--wp--preset--color--tomato)',
			},
			border: {
				width: '2px',
			},
			shadow: 'var(--wp--preset--shadow--natural)',
			outline: {
				style: 'dotted',
			},
			filter: {
				opacity: '40',
			},
			dimensions: {
				minHeight: '10px',
			},
			blocks: {
				'core/test-fiori-di-zucca': {
					color: {
						text: '#000000',
					},
				},
			},
		},
		settings: {
			color: {
				palette: {
					theme: [
						{
							slug: 'one',
							color: 'pink',
						},
					],
				},
				gradients: [
					{
						name: 'Something something',
						gradient:
							'linear-gradient(105deg,rgba(6,147,100,1) 0%,rgb(155,81,100) 100%)',
						slug: 'something-something',
					},
				],
			},
		},
	};
	const previous = {
		styles: {
			background: {
				backgroundImage: {
					url: 'https://example.com/image_new.jpg',
				},
				backgroundSize: 'contain',
				backgroundPosition: '40% 77%',
				backgroundRepeat: 'repeat',
			},
			typography: {
				fontSize: 'var(--wp--preset--font-size--fungus)',
				fontStyle: 'normal',
				fontWeight: '600',
				lineHeight: '1.85',
				fontFamily: 'var(--wp--preset--font-family--grapes)',
			},
			spacing: {
				padding: {
					top: '36px',
					right: '89px',
					bottom: '133px',
					left: 'var(--wp--preset--spacing--20)',
				},
				blockGap: '114px',
			},
			elements: {
				heading: {
					typography: {
						letterSpacing: '37px',
					},
				},
				h3: {
					typography: {
						lineHeight: '2',
					},
				},
				h6: {
					typography: {
						lineHeight: '1.2',
					},
				},
				caption: {
					typography: {
						fontSize: '1.11rem',
						fontStyle: 'normal',
						fontWeight: '600',
					},
				},
				link: {
					typography: {
						lineHeight: 2,
						textDecoration: 'line-through',
					},
					color: {
						text: 'var(--wp--preset--color--egg)',
					},
				},
			},
			color: {
				text: 'var(--wp--preset--color--tomato)',
				background: 'var(--wp--preset--color--pumpkin)',
			},
			blocks: {
				'core/test-fiori-di-zucca': {
					color: {
						text: '#fff',
					},
				},
			},
		},
		settings: {
			color: {
				palette: {
					theme: [
						{
							slug: 'one',
							color: 'blue',
						},
					],
					custom: [
						{
							slug: 'one',
							color: 'tomato',
						},
					],
				},
				gradients: [
					{
						name: 'Vivid cyan blue to vivid purple',
						gradient:
							'linear-gradient(135deg,rgba(6,147,227,1) 0%,rgb(155,81,224) 100%)',
						slug: 'vivid-cyan-blue-to-vivid-purple',
					},
				],
			},
			typography: {
				fluid: true,
			},
		},
	};

	beforeEach( () => {
		registerBlockType( 'core/test-fiori-di-zucca', {
			apiVersion: 3,
			attributes: {},
			save: () => {},
			category: 'text',
			title: 'Test pumpkin flowers',
			edit: () => {},
		} );
		registerBlockType( 'core/test-title', {
			apiVersion: 3,
			attributes: {},
			save: () => {},
			category: 'text',
			title: 'Title',
			edit: () => {},
		} );
		registerBlockType( 'core/test-button', {
			apiVersion: 3,
			attributes: {},
			save: () => {},
			category: 'text',
			title: 'Button',
			edit: () => {},
		} );
	} );

	afterEach( () => {
		getBlockTypes().forEach( ( block ) => {
			unregisterBlockType( block.name );
		} );
	} );

	describe( 'getGlobalStylesChanges()', () => {
		it( 'returns a list of changes', () => {
			const result = getGlobalStylesChanges( next, previous );
			expect( result ).toEqual( [
				'Background, Colors, Typography, Border, Shadow, Outline, Filter, Dimensions styles.',
				'Test pumpkin flowers block.',
				'H3, Caption, H6, Link elements.',
				'Color, Typography settings.',
			] );
		} );

		it( 'returns a list of truncated changes', () => {
			const resultA = getGlobalStylesChanges( next, previous, {
				maxResults: 4,
			} );
			expect( resultA ).toEqual( [
				'Background, Colors, Typography, Border styles.',
			] );
		} );

		it( 'skips unknown and unchanged keys', () => {
			const result = getGlobalStylesChanges(
				{
					styles: {
						frogs: {
							legs: 'green',
						},
						typography: {
							fontSize: '1rem',
						},
						settings: {
							'': {
								'': 'foo',
							},
						},
					},
				},
				{
					styles: {
						frogs: {
							legs: 'yellow',
						},
						typography: {
							fontSize: '1rem',
						},
						settings: {
							'': {
								'': 'bar',
							},
						},
					},
				}
			);
			expect( result ).toEqual( [] );
		} );

		it( 'includes viewport state in block change labels', () => {
			const result = getGlobalStylesChanges(
				{
					styles: {
						blocks: {
							'core/test-title': {
								'@mobile': {
									color: {
										text: '#111111',
									},
								},
							},
						},
					},
				},
				{
					styles: {
						blocks: {
							'core/test-title': {},
						},
					},
				}
			);

			expect( result ).toEqual( [ 'Title (Mobile) block.' ] );
		} );

		it( 'lists each style state change of a block as its own item', () => {
			const result = getGlobalStylesChanges(
				{
					styles: {
						blocks: {
							'core/test-title': {
								color: {
									text: '#000000',
								},
								'@mobile': {
									typography: {
										fontSize: '1rem',
									},
								},
								'@tablet': {
									color: {
										text: '#222222',
									},
								},
							},
						},
					},
				},
				{
					styles: {
						blocks: {
							'core/test-title': {},
						},
					},
				}
			);

			expect( result ).toEqual( [
				'Title, Title (Mobile), Title (Tablet) blocks.',
			] );
		} );

		it( 'includes combined viewport and pseudo state labels', () => {
			const result = getGlobalStylesChanges(
				{
					styles: {
						blocks: {
							'core/test-button': {
								'@mobile': {
									':hover': {
										color: {
											text: '#333333',
										},
									},
								},
							},
						},
						elements: {
							link: {
								':hover': {
									color: {
										text: '#444444',
									},
								},
							},
						},
					},
				},
				{
					styles: {
						blocks: {
							'core/test-button': {},
						},
						elements: {
							link: {},
						},
					},
				}
			);

			expect( result ).toEqual( [
				'Button (Mobile, Hover) block.',
				'Link (Hover) element.',
			] );
		} );
	} );

	describe( 'getGlobalStylesChangeGroups()', () => {
		it( 'lists each style state of a block as its own item', () => {
			const result = getGlobalStylesChangeGroups(
				{
					styles: {
						blocks: {
							'core/test-title': {
								color: {
									text: '#000000',
								},
								'@mobile': {
									typography: {
										fontSize: '1rem',
									},
								},
								'@tablet': {
									color: {
										text: '#222222',
									},
								},
							},
						},
					},
				},
				{
					styles: {
						blocks: {
							'core/test-title': {},
						},
					},
				}
			);

			expect( result ).toEqual( [
				{
					group: 'blocks',
					items: [
						{ label: 'Title', stateKeys: [] },
						{ label: 'Title', stateKeys: [ '@tablet' ] },
						{ label: 'Title', stateKeys: [ '@mobile' ] },
					],
				},
			] );
		} );

		it( 'keeps a Hover change and a Mobile change as separate items', () => {
			const result = getGlobalStylesChangeGroups(
				{
					styles: {
						blocks: {
							'core/test-title': {
								':hover': {
									color: {
										text: '#333333',
									},
								},
								'@mobile': {
									typography: {
										fontSize: '1rem',
									},
								},
							},
						},
					},
				},
				{
					styles: {
						blocks: {
							'core/test-title': {},
						},
					},
				}
			);

			expect( result ).toEqual( [
				{
					group: 'blocks',
					items: [
						{ label: 'Title', stateKeys: [ ':hover' ] },
						{ label: 'Title', stateKeys: [ '@mobile' ] },
					],
				},
			] );
		} );

		it( 'lists a viewport-only change as a single item', () => {
			const result = getGlobalStylesChangeGroups(
				{
					styles: {
						blocks: {
							'core/test-title': {
								'@mobile': {
									typography: {
										fontSize: '1rem',
									},
								},
							},
						},
					},
				},
				{
					styles: {
						blocks: {
							'core/test-title': {},
						},
					},
				}
			);

			expect( result ).toEqual( [
				{
					group: 'blocks',
					items: [ { label: 'Title', stateKeys: [ '@mobile' ] } ],
				},
			] );
		} );
	} );

	describe( 'getGlobalStylesChangelist()', () => {
		it( 'compares two objects and returns a cached list of changed keys', () => {
			const resultA = getGlobalStylesChangelist( next, previous );

			const defaultStateEntry = { stateKeys: [] };

			expect( resultA ).toEqual( [
				{ group: 'styles', label: 'Background', ...defaultStateEntry },
				{ group: 'styles', label: 'Colors', ...defaultStateEntry },
				{ group: 'styles', label: 'Typography', ...defaultStateEntry },
				{ group: 'styles', label: 'Border', ...defaultStateEntry },
				{ group: 'styles', label: 'Shadow', ...defaultStateEntry },
				{ group: 'styles', label: 'Outline', ...defaultStateEntry },
				{ group: 'styles', label: 'Filter', ...defaultStateEntry },
				{ group: 'styles', label: 'Dimensions', ...defaultStateEntry },
				{
					group: 'blocks',
					label: 'Test pumpkin flowers',
					...defaultStateEntry,
				},
				{ group: 'elements', label: 'H3', ...defaultStateEntry },
				{ group: 'elements', label: 'Caption', ...defaultStateEntry },
				{ group: 'elements', label: 'H6', ...defaultStateEntry },
				{ group: 'elements', label: 'Link', ...defaultStateEntry },
				{ group: 'settings', label: 'Color', ...defaultStateEntry },
				{
					group: 'settings',
					label: 'Typography',
					...defaultStateEntry,
				},
			] );

			const resultB = getGlobalStylesChangelist( next, previous );

			expect( resultB ).toEqual( resultA );
		} );
	} );
} );
