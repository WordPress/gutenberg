import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, renderHook, screen } from '@testing-library/react';
import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import { useDispatch } from '@wordpress/data';
import { createElement } from '@wordpress/element';
import { BlockEditorProvider, BlockInspector, BlockList } from '../../';
import { useSettings } from '../../components/use-settings';
import { getLayoutType } from '../../layouts';
import { unlock } from '../../lock-unlock';
import { store as blockEditorStore } from '../../store';
import {
	getLayoutStateOverrides,
	getResetLayout,
	getResponsiveLayoutStyles,
	hasLayoutPanelControls,
	useLayoutStyles,
} from '../layout';

vi.mock(
	import( '../../components/use-settings' ),
	async ( importOriginal ) => {
		const original = await importOriginal();
		return { ...original, useSettings: vi.fn( original.useSettings ) };
	}
);

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockResizeObserver();

describe( 'layout', () => {
	describe( 'useLayoutStyles()', () => {
		const attributes = {
			layout: { type: 'flex' },
			style: { spacing: { blockGap: '10px' } },
		};

		it.each( [ null, undefined ] )(
			'outputs no layout styles when the block gap setting is %s',
			( blockGapSetting ) => {
				vi.mocked( useSettings ).mockReturnValue( [ blockGapSetting ] );

				const { result } = renderHook( () =>
					useLayoutStyles( attributes, 'test/block', '.my-container' )
				);

				expect( result.current ).toBe( '' );
			}
		);

		it( 'outputs block gap styles when the theme opts into block gap', () => {
			vi.mocked( useSettings ).mockReturnValue( [ true ] );

			const { result } = renderHook( () =>
				useLayoutStyles( attributes, 'test/block', '.my-container' )
			);

			expect( result.current ).toContain(
				'.my-container { gap: 10px; }'
			);
		} );
	} );

	describe( 'hasLayoutPanelControls()', () => {
		it( 'does not show the layout panel when every flex layout control is disabled', () => {
			expect(
				hasLayoutPanelControls( {
					layoutType: getLayoutType( 'flex' ),
					constrainedType: getLayoutType( 'constrained' ),
					layoutBlockSupport: {
						allowSwitching: false,
						allowInheriting: false,
						allowEditing: true,
						allowOrientation: false,
						allowJustification: false,
						allowVerticalAlignment: false,
						allowWrap: false,
						allowSizingOnChildren: true,
						default: { type: 'flex' },
					},
					showInheritToggle: false,
					showLayoutTypeSwitcher: false,
					displayControlsForLegacyLayouts: false,
				} )
			).toBe( false );
		} );
	} );

	describe( 'Layout inspector', () => {
		const blockName = 'test/layout-inspector';

		beforeAll( () => {
			registerBlockType( blockName, {
				apiVersion: 3,
				title: 'Layout test block',
				category: 'design',
				attributes: {},
				supports: { layout: { default: { type: 'constrained' } } },
				edit: () => null,
				save: () => null,
			} );
		} );

		afterAll( () => {
			unregisterBlockType( blockName );
		} );

		it( 'hides the content width toggle when editing a viewport style state', async () => {
			const block = createBlock( blockName );
			const { result } = renderHook(
				() => unlock( useDispatch( blockEditorStore ) ),
				{
					wrapper: ( { children } ) =>
						createElement(
							BlockEditorProvider,
							{ value: [ block ] },
							createElement( BlockInspector ),
							createElement( BlockList ),
							children
						),
				}
			);

			await act( async () =>
				result.current.selectBlock( block.clientId )
			);
			const toggle = { name: 'Inner blocks use content width' };
			expect(
				await screen.findByRole( 'checkbox', toggle )
			).toBeInTheDocument();

			await act( async () => {
				await result.current.setResponsiveEditing( true );
				await result.current.setStyleStateViewport( '@mobile' );
			} );

			expect(
				screen.queryByRole( 'checkbox', toggle )
			).not.toBeInTheDocument();
		} );
	} );

	describe( 'Flex orientation variation switching', () => {
		const flexBlockName = 'test/flex-variations';

		beforeAll( () => {
			registerBlockType( flexBlockName, {
				apiVersion: 3,
				title: 'Flex variations test block',
				category: 'design',
				attributes: {},
				supports: {
					layout: {
						allowSwitching: false,
						allowInheriting: false,
						default: { type: 'flex' },
					},
				},
				variations: [
					{
						name: 'flex-row',
						title: 'Row',
						attributes: {
							layout: { type: 'flex', flexWrap: 'nowrap' },
						},
						scope: [ 'block' ],
						isActive: [ 'layout.type' ],
					},
					{
						name: 'flex-stack',
						title: 'Stack',
						attributes: {
							layout: {
								type: 'flex',
								orientation: 'vertical',
							},
						},
						scope: [ 'block' ],
						isActive: [ 'layout.type', 'layout.orientation' ],
					},
				],
				edit: () => null,
				save: () => null,
			} );
		} );

		afterAll( () => {
			unregisterBlockType( flexBlockName );
		} );

		const renderFlexInspector = ( layout: Record< string, unknown > ) => {
			const block = createBlock( flexBlockName, { layout } );
			const { result } = renderHook(
				() => unlock( useDispatch( blockEditorStore ) ),
				{
					wrapper: ( { children } ) =>
						createElement(
							BlockEditorProvider,
							{ value: [ block ] },
							createElement( BlockInspector ),
							createElement( BlockList ),
							children
						),
				}
			);
			return { block, result };
		};

		it( 'keeps the wrapping toggle hidden for existing Stack blocks without flexWrap', async () => {
			const { block, result } = renderFlexInspector( {
				type: 'flex',
				orientation: 'vertical',
			} );

			await act( async () =>
				result.current.selectBlock( block.clientId )
			);

			expect(
				await screen.findByRole( 'radio', { name: 'Vertical' } )
			).toBeChecked();
			expect(
				screen.queryByRole( 'checkbox', {
					name: 'Allow to wrap to multiple lines',
				} )
			).not.toBeInTheDocument();
		} );

		it( 'keeps the wrapping toggle hidden when switching a Row to Vertical and back to Horizontal', async () => {
			const { block, result } = renderFlexInspector( {
				type: 'flex',
				flexWrap: 'nowrap',
			} );

			await act( async () =>
				result.current.selectBlock( block.clientId )
			);

			const verticalRadio = await screen.findByRole( 'radio', {
				name: 'Vertical',
			} );
			const horizontalRadio = screen.getByRole( 'radio', {
				name: 'Horizontal',
			} );

			expect(
				screen.queryByRole( 'checkbox', {
					name: 'Allow to wrap to multiple lines',
				} )
			).not.toBeInTheDocument();

			await act( async () => {
				verticalRadio.click();
			} );

			expect(
				screen.queryByRole( 'checkbox', {
					name: 'Allow to wrap to multiple lines',
				} )
			).not.toBeInTheDocument();

			await act( async () => {
				horizontalRadio.click();
			} );

			expect(
				screen.queryByRole( 'checkbox', {
					name: 'Allow to wrap to multiple lines',
				} )
			).not.toBeInTheDocument();
		} );

		it( 'preserves a custom flexWrap value when switching orientation', async () => {
			const { block, result } = renderFlexInspector( {
				type: 'flex',
				flexWrap: 'wrap',
			} );

			await act( async () =>
				result.current.selectBlock( block.clientId )
			);

			expect(
				await screen.findByRole( 'checkbox', {
					name: 'Allow to wrap to multiple lines',
				} )
			).toBeChecked();

			const verticalRadio = screen.getByRole( 'radio', {
				name: 'Vertical',
			} );
			await act( async () => {
				verticalRadio.click();
			} );

			// Switching back to Horizontal should keep the user's custom 'wrap' value.
			const horizontalRadio = screen.getByRole( 'radio', {
				name: 'Horizontal',
			} );
			await act( async () => {
				horizontalRadio.click();
			} );

			expect(
				screen.getByRole( 'checkbox', {
					name: 'Allow to wrap to multiple lines',
				} )
			).toBeChecked();
		} );
	} );

	describe( 'getResetLayout()', () => {
		it( 'should reset to variation layout defaults', () => {
			const layout = getResetLayout(
				{ default: { type: 'flex' } },
				{
					attributes: {
						layout: {
							type: 'grid',
							columnCount: 3,
						},
					},
				}
			);

			expect( layout ).toEqual( {
				type: 'grid',
				columnCount: 3,
			} );
		} );

		it( 'should fall back to the block support layout defaults', () => {
			const layout = getResetLayout(
				{
					default: {
						type: 'flex',
						flexWrap: 'nowrap',
					},
				},
				undefined
			);

			expect( layout ).toEqual( {
				type: 'flex',
				flexWrap: 'nowrap',
			} );
		} );

		it( 'should return undefined when there is no layout config', () => {
			expect( getResetLayout() ).toBeUndefined();
		} );
	} );

	describe( 'getLayoutStateOverrides()', () => {
		it( 'preserves explicit unsets for layout values inherited from the default state', () => {
			expect(
				getLayoutStateOverrides(
					{ type: 'grid', columnCount: undefined },
					{ type: 'grid', columnCount: 3 }
				)
			).toEqual( {
				columnCount: null,
			} );
		} );

		it( 'removes undefined layout values that are not inherited from the default state', () => {
			expect(
				getLayoutStateOverrides(
					{ type: 'grid', columnCount: undefined },
					{ type: 'grid' }
				)
			).toBeUndefined();
		} );
	} );

	describe( 'getResponsiveLayoutStyles()', () => {
		it( 'generates responsive block gap styles for flow layouts', () => {
			expect(
				getResponsiveLayoutStyles( {
					attributes: {
						style: {
							'@mobile': {
								spacing: {
									blockGap: '12px',
								},
							},
						},
					},
					blockName: 'core/group',
					selector: '.wp-container-test',
					layout: { type: 'default' },
					hasBlockGapSupport: true,
				} )
			).toBe(
				'@media (width <= 480px){.wp-container-test > :first-child { margin-block-start: 0; }.wp-container-test > :last-child { margin-block-end: 0; }.wp-container-test > * { margin-block-start: 12px; margin-block-end: 0; }}'
			);
		} );

		it( 'generates responsive block gap styles for flex layouts', () => {
			expect(
				getResponsiveLayoutStyles( {
					attributes: {
						style: {
							'@mobile': {
								spacing: {
									blockGap: '12px',
								},
							},
						},
					},
					blockName: 'core/group',
					selector: '.wp-container-test',
					layout: { type: 'flex' },
					hasBlockGapSupport: true,
				} )
			).toBe(
				'@media (width <= 480px){.wp-container-test { gap: 12px; }}'
			);
		} );

		it( 'generates responsive layout styles for viewport layout overrides', () => {
			expect(
				getResponsiveLayoutStyles( {
					attributes: {
						style: {
							'@mobile': {
								layout: {
									minimumColumnWidth: '8rem',
								},
							},
						},
					},
					blockName: 'core/group',
					selector: '.wp-container-test',
					layout: { type: 'grid' },
					hasBlockGapSupport: true,
				} )
			).toBe(
				'@media (width <= 480px){.wp-container-test { grid-template-columns: repeat(auto-fill, minmax(min(8rem, 100%), 1fr)); }}'
			);
		} );

		it( 'generates responsive layout styles for grid column overrides', () => {
			expect(
				getResponsiveLayoutStyles( {
					attributes: {
						style: {
							'@mobile': {
								layout: {
									columnCount: 3,
								},
							},
						},
					},
					blockName: 'core/group',
					selector: '.wp-container-test',
					layout: { type: 'grid' },
					hasBlockGapSupport: true,
				} )
			).toBe(
				'@media (width <= 480px){.wp-container-test { grid-template-columns: repeat(3, minmax(0, 1fr)); }}'
			);
		} );

		it( 'generates responsive auto grid columns when column count is unset', () => {
			expect(
				getResponsiveLayoutStyles( {
					attributes: {
						style: {
							'@mobile': {
								layout: {
									columnCount: null,
								},
							},
						},
					},
					blockName: 'core/group',
					selector: '.wp-container-test',
					layout: { type: 'grid', columnCount: 3 },
					hasBlockGapSupport: true,
				} )
			).toBe(
				'@media (width <= 480px){.wp-container-test { grid-template-columns: repeat(auto-fill, minmax(min(12rem, 100%), 1fr)); container-type: inline-size; }}'
			);
		} );

		it( 'generates responsive constrained size resets when content width is unset', () => {
			const result = getResponsiveLayoutStyles( {
				attributes: {
					style: {
						'@mobile': {
							layout: {
								contentSize: null,
							},
						},
					},
				},
				blockName: 'core/group',
				selector: '.wp-container-test',
				layout: { type: 'constrained', contentSize: '800px' },
				hasBlockGapSupport: true,
			} );

			expect( result ).toContain( '@media (width <= 480px)' );
			expect( result ).toContain(
				'max-width: var(--wp--style--global--content-size, none);'
			);
			expect( result ).toContain(
				'max-width: var(--wp--style--global--wide-size, none);'
			);
		} );

		it( 'keeps responsive grid column overrides when block gap is also changed', () => {
			expect(
				getResponsiveLayoutStyles( {
					attributes: {
						style: {
							'@mobile': {
								layout: {
									columnCount: 3,
								},
								spacing: {
									blockGap: '12px',
								},
							},
						},
					},
					blockName: 'core/group',
					selector: '.wp-container-test',
					layout: { type: 'grid' },
					hasBlockGapSupport: true,
				} )
			).toBe(
				'@media (width <= 480px){.wp-container-test { grid-template-columns: repeat(3, minmax(0, 1fr)); }.wp-container-test { gap: 12px; }}'
			);
		} );

		it( 'does not repeat unchanged grid layout declarations for responsive block gap styles', () => {
			expect(
				getResponsiveLayoutStyles( {
					attributes: {
						style: {
							'@tablet': {
								spacing: {
									blockGap: '12px',
								},
							},
						},
					},
					blockName: 'core/group',
					selector: '.wp-container-test',
					layout: { type: 'grid', minimumColumnWidth: '12rem' },
					hasBlockGapSupport: true,
				} )
			).toBe(
				'@media (480px < width <= 782px){.wp-container-test { gap: 12px; }}'
			);
		} );
	} );
} );
