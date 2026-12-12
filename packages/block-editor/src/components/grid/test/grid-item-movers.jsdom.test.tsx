import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
	createBlock,
	registerBlockType,
	store as blocksStore,
	unregisterBlockType,
} from '@wordpress/blocks';
import { SlotFillProvider } from '@wordpress/components';
import { createRegistry, RegistryProvider, useSelect } from '@wordpress/data';
import { store as keyboardShortcutsStore } from '@wordpress/keyboard-shortcuts';
import { store as noticesStore } from '@wordpress/notices';
import BlockControls from '../../block-controls';
import BlockTools from '../../block-tools';
import {
	BlockEditContextProvider,
	mayDisplayControlsKey,
} from '../../block-edit/context';
import { store as blockEditorStore } from '../../../store';
import { getUpdatedChildLayoutStyle } from '../../../hooks/layout-child-utils';
import { GridItemMovers } from '../grid-item-movers';
import type {
	BlockStyleState,
	ChildLayoutBlockStyle,
} from '../../../hooks/types';

describe( 'manual grid item movers', () => {
	beforeAll( () => {
		registerBlockType( 'test/grid-mover', {
			apiVersion: 3,
			title: 'Grid item',
			category: 'design',
			attributes: {
				style: { type: 'object' },
				lock: { type: 'object' },
			},
		} );
	} );

	afterAll( () => unregisterBlockType( 'test/grid-mover' ) );

	it.each( [
		{ name: 'default', viewport: 'default', slot: 'parent' },
		{ name: 'mobile', viewport: '@mobile', slot: 'style-state' },
	] )( 'moves a grid item in the $name state', ( { viewport, slot } ) => {
		const registry = createRegistry();
		registry.register( blocksStore );
		registry.register( blockEditorStore );
		const item = createBlock( 'test/grid-mover', {
			style: {
				layout: { columnStart: 2, rowStart: 1 },
				'@mobile': { layout: { rowStart: 2 } },
			},
		} );
		const sibling = createBlock( 'test/grid-mover', {
			style: { layout: { columnStart: 3, rowStart: 1 } },
		} );
		const grid = createBlock( 'test/grid-mover', {}, [ item, sibling ] );
		registry.dispatch( blockEditorStore ).resetBlocks( [ grid ] );
		const selectedState: BlockStyleState = { viewport, pseudo: 'default' };

		function Movers() {
			const style = useSelect(
				( select ) =>
					select( blockEditorStore ).getBlockAttributes(
						item.clientId
					)?.style as ChildLayoutBlockStyle,
				[]
			);
			return (
				<GridItemMovers
					style={ style }
					selectedState={ selectedState }
					isResponsiveEditing
					parentLayout={ { columnCount: 4, rowCount: 3 } }
					gridClientId={ grid.clientId }
					blockClientId={ item.clientId }
					onChange={ ( layout ) =>
						registry
							.dispatch( blockEditorStore )
							.updateBlockAttributes( item.clientId, {
								style: getUpdatedChildLayoutStyle(
									style,
									layout,
									selectedState
								),
							} )
					}
				/>
			);
		}

		render(
			<RegistryProvider value={ registry }>
				<SlotFillProvider>
					<BlockEditContextProvider
						value={ {
							name: 'test/grid-mover',
							isSelected: true,
							[ mayDisplayControlsKey ]: true,
						} }
					>
						<Movers />
					</BlockEditContextProvider>
					<BlockControls.Slot group={ slot } />
				</SlotFillProvider>
			</RegistryProvider>
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Move right' } ) );
		fireEvent.click( screen.getByRole( 'button', { name: 'Move down' } ) );

		expect(
			registry
				.select( blockEditorStore )
				.getBlockAttributes( item.clientId )?.style
		).toEqual(
			viewport === '@mobile'
				? {
						layout: { columnStart: 2, rowStart: 1 },
						'@mobile': { layout: { columnStart: 3, rowStart: 3 } },
					}
				: {
						layout: { columnStart: 3, rowStart: 2 },
						'@mobile': { layout: { rowStart: 2 } },
					}
		);
		expect(
			registry.select( blockEditorStore ).getBlockOrder( grid.clientId )
		).toEqual(
			viewport === '@mobile'
				? [ item.clientId, sibling.clientId ]
				: [ sibling.clientId, item.clientId ]
		);
	} );

	it.each( [ { viewport: 'default' }, { viewport: '@mobile' } ] )(
		'moves a selected grid item with shortcuts in the $viewport state',
		( { viewport } ) => {
			const registry = createRegistry();
			registry.register( blocksStore );
			registry.register( blockEditorStore );
			registry.register( keyboardShortcutsStore );
			registry.register( noticesStore );
			for ( const [ name, character ] of [
				[ 'move-grid-left', 'r' ],
				[ 'move-grid-right', 'u' ],
				[ 'move-up', 't' ],
				[ 'move-down', 'y' ],
			] ) {
				registry.dispatch( keyboardShortcutsStore ).registerShortcut( {
					name: `core/block-editor/${ name }`,
					category: 'block',
					description: name,
					keyCombination: { modifier: 'secondary', character },
				} );
			}
			const item = createBlock( 'test/grid-mover', {
				style: { layout: { columnStart: 2, rowStart: 2 } },
			} );
			const sibling = createBlock( 'test/grid-mover', {
				style: { layout: { columnStart: 3, rowStart: 2 } },
			} );
			const grid = createBlock( 'test/grid-mover', {}, [
				item,
				sibling,
			] );
			const other = createBlock( 'test/grid-mover' );
			registry
				.dispatch( blockEditorStore )
				.resetBlocks( [ grid, other ] );
			registry.dispatch( blockEditorStore ).selectBlock( item.clientId );
			const selectedState: BlockStyleState = {
				viewport,
				pseudo: 'default',
			};

			function Movers() {
				const style = useSelect(
					( select ) =>
						select( blockEditorStore ).getBlockAttributes(
							item.clientId
						)?.style as ChildLayoutBlockStyle,
					[]
				);
				return (
					<GridItemMovers
						style={ style }
						selectedState={ selectedState }
						parentLayout={ { columnCount: 3, rowCount: 3 } }
						gridClientId={ grid.clientId }
						blockClientId={ item.clientId }
						onChange={ ( layout ) =>
							registry
								.dispatch( blockEditorStore )
								.updateBlockAttributes( item.clientId, {
									style: getUpdatedChildLayoutStyle(
										style,
										layout,
										selectedState
									),
								} )
						}
					/>
				);
			}

			render(
				<RegistryProvider value={ registry }>
					<SlotFillProvider>
						<BlockEditContextProvider
							value={ {
								name: 'test/grid-mover',
								isSelected: true,
								[ mayDisplayControlsKey ]: true,
							} }
						>
							<BlockTools>
								<Movers />
								<div data-testid="canvas" />
							</BlockTools>
						</BlockEditContextProvider>
					</SlotFillProvider>
				</RegistryProvider>
			);
			const canvas = screen.getByTestId( 'canvas' );
			const press = ( key: string ) =>
				fireEvent.keyDown( canvas, {
					key,
					keyCode: key.toUpperCase().charCodeAt( 0 ),
					ctrlKey: true,
					altKey: true,
					shiftKey: true,
				} );
			const layout = () => {
				const style = registry
					.select( blockEditorStore )
					.getBlockAttributes( item.clientId )?.style as
					ChildLayoutBlockStyle | undefined;
				return viewport === '@mobile'
					? {
							...style?.layout,
							...( style?.[ '@mobile' ] as ChildLayoutBlockStyle )
								?.layout,
						}
					: style?.layout;
			};
			press( 'r' );
			expect( layout() ).toEqual( { columnStart: 1, rowStart: 2 } );
			press( 'r' );
			expect( layout() ).toEqual( { columnStart: 1, rowStart: 2 } );
			press( 'u' );
			press( 'u' );
			press( 'u' );
			expect( layout() ).toEqual( { columnStart: 3, rowStart: 2 } );
			press( 'y' );
			press( 'y' );
			expect( layout() ).toEqual( { columnStart: 3, rowStart: 3 } );
			expect(
				registry
					.select( blockEditorStore )
					.getBlockOrder( grid.clientId )
			).toEqual(
				viewport === '@mobile'
					? [ item.clientId, sibling.clientId ]
					: [ sibling.clientId, item.clientId ]
			);
			press( 'r' );
			press( 't' );
			press( 't' );
			expect( layout() ).toEqual( { columnStart: 2, rowStart: 1 } );
			press( 't' );
			expect( layout() ).toEqual( { columnStart: 2, rowStart: 1 } );
			press( 'y' );
			expect( layout() ).toEqual( { columnStart: 2, rowStart: 2 } );
			expect(
				registry
					.select( blockEditorStore )
					.getBlockOrder( grid.clientId )
			).toEqual( [ item.clientId, sibling.clientId ] );
			act( () => {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( item.clientId, {
						lock: { move: true },
					} );
			} );
			press( 'r' );
			press( 'y' );
			expect( layout() ).toEqual( { columnStart: 2, rowStart: 2 } );
			act( () => {
				registry
					.dispatch( blockEditorStore )
					.selectBlock( other.clientId );
			} );
			press( 't' );
			expect(
				registry.select( blockEditorStore ).getBlockOrder()
			).toEqual( [ other.clientId, grid.clientId ] );
		}
	);
} );
