import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderHook, screen } from '@testing-library/react';
import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import { useDispatch, useRegistry } from '@wordpress/data';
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

		async function renderViewportGridInspector(
			...grids: ReturnType< typeof createBlock >[]
		) {
			const { result } = renderHook(
				() => {
					const registry = useRegistry();
					return {
						actions: unlock( useDispatch( blockEditorStore ) ),
						getBlockAttributes:
							registry.select( blockEditorStore )
								.getBlockAttributes,
					};
				},
				{
					wrapper: ( { children } ) =>
						createElement(
							BlockEditorProvider,
							{ value: grids },
							createElement( BlockInspector ),
							createElement( BlockList ),
							children
						),
				}
			);
			await act( async () => {
				if ( grids.length > 1 ) {
					await result.current.actions.multiSelect(
						grids[ 0 ].clientId,
						grids[ grids.length - 1 ].clientId
					);
				} else {
					await result.current.actions.selectBlock(
						grids[ 0 ].clientId
					);
				}
				await result.current.actions.setResponsiveEditing( true );
				await result.current.actions.setStyleStateViewport( '@mobile' );
			} );
			return result.current;
		}

		beforeAll( () => {
			registerBlockType( blockName, {
				apiVersion: 3,
				title: 'Layout test block',
				category: 'design',
				attributes: { style: { type: 'object' } },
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

		it( 'fits grid children into fewer columns in the selected viewport', async () => {
			const wide = createBlock( blockName, {
				style: {
					layout: { columnSpan: 5, rowSpan: 2 },
					'@tablet': { layout: { columnSpan: 3 } },
				},
			} );
			const pinned = createBlock( blockName, {
				style: {
					layout: { columnStart: 4, rowStart: 2 },
					'@mobile': {
						layout: { columnStart: 3, columnSpan: 2 },
						spacing: { padding: { top: '1rem' } },
					},
				},
			} );
			const fitting = createBlock( blockName, {
				style: { layout: { columnStart: 2, rowStart: 1 } },
			} );
			const rowLocked = createBlock( blockName, {
				style: { layout: { rowStart: 1, columnSpan: 2 } },
			} );
			const grid = createBlock(
				blockName,
				{ layout: { type: 'grid', columnCount: 6 } },
				[ wide, pinned, fitting, rowLocked ]
			);
			const { getBlockAttributes } =
				await renderViewportGridInspector( grid );

			fireEvent.change(
				await screen.findByRole( 'spinbutton', { name: 'Columns' } ),
				{ target: { value: '2' } }
			);

			expect( getBlockAttributes( grid.clientId ) ).toMatchObject( {
				layout: { type: 'grid', columnCount: 6 },
				style: { '@mobile': { layout: { columnCount: 2 } } },
			} );
			expect( getBlockAttributes( wide.clientId )?.style ).toEqual( {
				...( wide.attributes.style as object ),
				'@mobile': { layout: { columnSpan: 2 } },
			} );
			expect( getBlockAttributes( pinned.clientId )?.style ).toEqual( {
				layout: { columnStart: 4, rowStart: 2 },
				'@mobile': {
					layout: {
						columnStart: null,
						rowStart: null,
						columnSpan: 2,
					},
					spacing: { padding: { top: '1rem' } },
				},
			} );
			expect( getBlockAttributes( fitting.clientId )?.style ).toEqual(
				fitting.attributes.style
			);
			expect( getBlockAttributes( rowLocked.clientId )?.style ).toEqual( {
				layout: { rowStart: 1, columnSpan: 2 },
				'@mobile': { layout: { rowStart: null } },
			} );
		} );

		it( 'moves manual-grid children into available cells when reducing viewport columns', async () => {
			const fitting = createBlock( blockName, {
				style: {
					layout: { columnStart: 1, rowStart: 1, columnSpan: 2 },
				},
			} );
			const pinned = createBlock( blockName, {
				style: {
					layout: { columnStart: 3, rowStart: 1, columnSpan: 3 },
				},
			} );
			const grid = createBlock(
				blockName,
				{
					layout: {
						type: 'grid',
						columnCount: 6,
						rowCount: 1,
						isManualPlacement: true,
					},
				},
				[ fitting, pinned ]
			);
			const { getBlockAttributes } =
				await renderViewportGridInspector( grid );

			fireEvent.change(
				await screen.findByRole( 'spinbutton', { name: 'Columns' } ),
				{ target: { value: '2' } }
			);

			expect( getBlockAttributes( grid.clientId ) ).toMatchObject( {
				layout: { columnCount: 6, rowCount: 1 },
				style: {
					'@mobile': { layout: { columnCount: 2, rowCount: 2 } },
				},
			} );
			expect( getBlockAttributes( fitting.clientId )?.style ).toEqual(
				fitting.attributes.style
			);
			expect( getBlockAttributes( pinned.clientId )?.style ).toEqual( {
				layout: { columnStart: 3, rowStart: 1, columnSpan: 3 },
				'@mobile': {
					layout: { columnStart: 1, rowStart: 2, columnSpan: 2 },
				},
			} );
		} );

		it( 'fits the children of every selected grid whose column count decreases', async () => {
			const firstChild = createBlock( blockName, {
				style: { layout: { columnSpan: 4 } },
			} );
			const secondChild = createBlock( blockName, {
				style: { layout: { columnStart: 3, rowStart: 1 } },
			} );
			const firstGrid = createBlock(
				blockName,
				{ layout: { type: 'grid', columnCount: 6 } },
				[ firstChild ]
			);
			const secondGrid = createBlock(
				blockName,
				{ layout: { type: 'grid', columnCount: 4 } },
				[ secondChild ]
			);
			const { getBlockAttributes } = await renderViewportGridInspector(
				firstGrid,
				secondGrid
			);
			fireEvent.change(
				await screen.findByRole( 'spinbutton', { name: 'Columns' } ),
				{ target: { value: '2' } }
			);
			for ( const grid of [ firstGrid, secondGrid ] ) {
				expect(
					getBlockAttributes( grid.clientId )?.style
				).toMatchObject( {
					'@mobile': { layout: { columnCount: 2 } },
				} );
			}
			expect( getBlockAttributes( firstChild.clientId )?.style ).toEqual(
				{
					layout: { columnSpan: 4 },
					'@mobile': { layout: { columnSpan: 2 } },
				}
			);
			expect( getBlockAttributes( secondChild.clientId )?.style ).toEqual(
				{
					layout: { columnStart: 3, rowStart: 1 },
					'@mobile': {
						layout: { columnStart: null, rowStart: null },
					},
				}
			);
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
