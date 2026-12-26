import { registerBlockType } from '@wordpress/blocks';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { StrictMode, useState } from '@wordpress/element';
import type { ComponentType } from 'react';
import type { Block } from '@wordpress/blocks';
import type { DataRegistry } from '@wordpress/data';
import type {
	BlockEditorProviderProps,
	BlockSelectionState,
	RegistryProvidedProps,
	UseBlockSyncProps,
} from '../types';
import useBlockSync from '../use-block-sync';
import withRegistryProvider from '../with-registry-provider';
import { SelectionContext } from '../selection-context';
import { createSelectionReconciler } from '../selection-reconciler';
import type { SelectionReconciler } from '../selection-reconciler';
import * as blockEditorActions from '../../../store/actions';
import { store as blockEditorStore } from '../../../store';
vi.mock( import( '../../../store/actions' ), async ( importOriginal ) => {
	const actions = await importOriginal();
	return {
		...actions,
		resetBlocks: vi.fn( actions.resetBlocks ),
		resetSelection: vi.fn( actions.resetSelection ),
		replaceInnerBlocks: vi.fn( actions.replaceInnerBlocks ),
		setHasControlledInnerBlocks: vi.fn(
			actions.setHasControlledInnerBlocks
		),
	};
} );

/*
 * The tests pass partial blocks, and a callback receiving the registry the
 * provider creates.
 */
type TestBlock = Partial< Omit< Block, 'innerBlocks' > > & {
	innerBlocks?: TestBlock[];
};

type TestWrapperProps = Omit< BlockEditorProviderProps, 'value' > & {
	value?: TestBlock[];
	setRegistry?: ( registry: DataRegistry ) => void;
};

const TestWrapper = withRegistryProvider(
	(
		props: RegistryProvidedProps & Pick< TestWrapperProps, 'setRegistry' >
	) => {
		if ( props.setRegistry ) {
			props.setRegistry( props.registry );
		}
		useBlockSync( props );
		return null;
	}
) as ComponentType< TestWrapperProps >;

describe( 'useBlockSync hook', () => {
	beforeAll( () => {
		registerBlockType( 'test/test-block', {
			apiVersion: 3,
			title: 'Test block',
			attributes: {
				foo: { type: 'number' },
			},
		} );
	} );

	afterEach( () => {
		vi.clearAllMocks();
	} );

	it( 'resets the block-editor blocks when the controlled value changes', async () => {
		const fakeBlocks: Block[] = [];
		const resetBlocks = vi.spyOn( blockEditorActions, 'resetBlocks' );
		const replaceInnerBlocks = vi.spyOn(
			blockEditorActions,
			'replaceInnerBlocks'
		);
		const onChange = vi.fn();
		const onInput = vi.fn();

		const { rerender, unmount } = render(
			<TestWrapper
				value={ fakeBlocks }
				onChange={ onChange }
				onInput={ onInput }
			/>
		);

		// Reset blocks should be called on mount.
		expect( onChange ).not.toHaveBeenCalled();
		expect( onInput ).not.toHaveBeenCalled();
		expect( replaceInnerBlocks ).not.toHaveBeenCalled();
		expect( resetBlocks ).toHaveBeenCalledWith( fakeBlocks );
		expect( resetBlocks ).toHaveBeenCalledTimes( 1 );

		const testBlocks = [
			{ clientId: 'a', innerBlocks: [], attributes: { foo: 1 } },
		];
		rerender(
			<TestWrapper
				value={ testBlocks }
				onChange={ onChange }
				onInput={ onInput }
			/>
		);

		// Reset blocks should be called when the incoming value changes.
		expect( onChange ).not.toHaveBeenCalled();
		expect( onInput ).not.toHaveBeenCalled();
		expect( replaceInnerBlocks ).not.toHaveBeenCalled();
		expect( resetBlocks ).toHaveBeenCalledWith( testBlocks );
		expect( resetBlocks ).toHaveBeenCalledTimes( 2 );

		unmount();

		expect( onChange ).not.toHaveBeenCalled();
		expect( onInput ).not.toHaveBeenCalled();
		expect( replaceInnerBlocks ).not.toHaveBeenCalled();
		expect( resetBlocks ).toHaveBeenCalledWith( [] );
		expect( resetBlocks ).toHaveBeenCalledTimes( 3 );
	} );

	it( 'replaces the inner blocks of a block when the controlled value changes if a clientId is passed', async () => {
		const fakeBlocks: Block[] = [];
		const replaceInnerBlocks = vi.spyOn(
			blockEditorActions,
			'replaceInnerBlocks'
		);
		const resetBlocks = vi.spyOn( blockEditorActions, 'resetBlocks' );
		const onChange = vi.fn();
		const onInput = vi.fn();

		const { rerender, unmount } = render(
			<TestWrapper
				clientId="test"
				value={ fakeBlocks }
				onChange={ onChange }
				onInput={ onInput }
			/>
		);

		expect( resetBlocks ).not.toHaveBeenCalled();
		expect( onChange ).not.toHaveBeenCalled();
		expect( onInput ).not.toHaveBeenCalled();
		expect( replaceInnerBlocks ).toHaveBeenCalledWith(
			'test', // It should use the given client ID.
			fakeBlocks // It should use the controlled blocks value.
		);
		expect( replaceInnerBlocks ).toHaveBeenCalledTimes( 1 );

		const testBlocks = [
			{
				name: 'test/test-block',
				clientId: 'a',
				innerBlocks: [],
				attributes: { foo: 1 },
			},
		];
		rerender(
			<TestWrapper
				clientId="test"
				value={ testBlocks }
				onChange={ onChange }
				onInput={ onInput }
			/>
		);

		// Reset blocks should be called when the incoming value changes.
		expect( onChange ).not.toHaveBeenCalled();
		expect( onInput ).not.toHaveBeenCalled();
		expect( resetBlocks ).not.toHaveBeenCalled();
		expect( replaceInnerBlocks ).toHaveBeenCalledWith( 'test', [
			expect.objectContaining( { name: 'test/test-block' } ),
		] );
		expect( replaceInnerBlocks ).toHaveBeenCalledTimes( 2 );

		unmount();

		expect( onChange ).not.toHaveBeenCalled();
		expect( onInput ).not.toHaveBeenCalled();
		expect( resetBlocks ).not.toHaveBeenCalled();
		expect( replaceInnerBlocks ).toHaveBeenCalledWith( 'test', [] );
		expect( replaceInnerBlocks ).toHaveBeenCalledTimes( 3 );
	} );

	it( 'does not add the controlled blocks to the block-editor store if the store already contains them', async () => {
		const replaceInnerBlocks = vi.spyOn(
			blockEditorActions,
			'replaceInnerBlocks'
		);
		const onChange = vi.fn();
		const onInput = vi.fn();

		const value1 = [
			{
				name: 'test/test-block',
				clientId: 'a',
				innerBlocks: [],
				attributes: { foo: 1 },
			},
		];

		let registry!: DataRegistry;
		const setRegistry = ( reg: DataRegistry ) => {
			registry = reg;
		};
		const { rerender } = render(
			<TestWrapper
				setRegistry={ setRegistry }
				clientId="test"
				value={ value1 }
				onChange={ onChange }
				onInput={ onInput }
			/>
		);

		registry
			.dispatch( blockEditorStore )
			.updateBlockAttributes( 'a', { foo: 2 } );

		const newBlockValue = registry
			.select( blockEditorStore )
			.getBlocks( 'test' );
		replaceInnerBlocks.mockClear();

		// Assert that the reference has changed so that the side effect will be
		// triggered once more.
		expect( newBlockValue ).not.toBe( value1 );

		rerender(
			<TestWrapper
				clientId="test"
				value={ newBlockValue }
				onChange={ onChange }
				onInput={ onInput }
			/>
		);

		// replaceInnerBlocks should not be called when the controlling
		// block value is the same as what already exists in the store.
		expect( replaceInnerBlocks ).not.toHaveBeenCalled();
	} );

	it( 'sets a block as an inner block controller if a clientId is provided', async () => {
		const setAsController = vi.spyOn(
			blockEditorActions,
			'setHasControlledInnerBlocks'
		);

		render(
			<TestWrapper
				clientId="test"
				value={ [] }
				onChange={ vi.fn() }
				onInput={ vi.fn() }
			/>
		);
		expect( setAsController ).toHaveBeenCalledWith( 'test', true );
	} );

	it( 'calls onInput when a non-persistent block change occurs', async () => {
		const onChange = vi.fn();
		const onInput = vi.fn();
		const value1 = [
			{ clientId: 'a', innerBlocks: [], attributes: { foo: 1 } },
		];
		let registry!: DataRegistry;
		const setRegistry = ( reg: DataRegistry ) => {
			registry = reg;
		};
		render(
			<TestWrapper
				setRegistry={ setRegistry }
				value={ value1 }
				onChange={ onChange }
				onInput={ onInput }
			/>
		);
		onChange.mockClear();
		onInput.mockClear();

		// Create a non-persistent change.
		registry
			.dispatch( blockEditorStore )
			.__unstableMarkNextChangeAsNotPersistent();
		registry
			.dispatch( blockEditorStore )
			.updateBlockAttributes( 'a', { foo: 2 } );

		expect( onInput ).toHaveBeenCalledWith(
			[ { clientId: 'a', innerBlocks: [], attributes: { foo: 2 } } ],
			expect.objectContaining( { selection: expect.any( Object ) } )
		);
		expect( onChange ).not.toHaveBeenCalled();
	} );

	it( 'passes undoIgnore when a non-persistent block change ignores history', async () => {
		const onChange = vi.fn();
		const onInput = vi.fn();
		const value1 = [
			{ clientId: 'a', innerBlocks: [], attributes: { foo: 1 } },
		];
		let registry!: DataRegistry;
		const setRegistry = ( reg: DataRegistry ) => {
			registry = reg;
		};
		render(
			<TestWrapper
				setRegistry={ setRegistry }
				value={ value1 }
				onChange={ onChange }
				onInput={ onInput }
			/>
		);
		onChange.mockClear();
		onInput.mockClear();

		registry
			.dispatch( blockEditorStore )
			.__unstableMarkNextChangeAsNotPersistent( {
				history: 'ignore',
			} );
		registry
			.dispatch( blockEditorStore )
			.updateBlockAttributes( 'a', { foo: 2 } );

		expect( onInput ).toHaveBeenCalledWith(
			[ { clientId: 'a', innerBlocks: [], attributes: { foo: 2 } } ],
			expect.objectContaining( {
				selection: expect.any( Object ),
				undoIgnore: true,
			} )
		);
		expect( onChange ).not.toHaveBeenCalled();
	} );

	it( 'calls onChange if a persistent change occurs', async () => {
		const onChange = vi.fn();
		const onInput = vi.fn();

		const value1 = [
			{ clientId: 'a', innerBlocks: [], attributes: { foo: 1 } },
		];
		let registry!: DataRegistry;
		const setRegistry = ( reg: DataRegistry ) => {
			registry = reg;
		};
		render(
			<TestWrapper
				setRegistry={ setRegistry }
				value={ value1 }
				onChange={ onChange }
				onInput={ onInput }
			/>
		);
		onChange.mockClear();
		onInput.mockClear();

		// Create a persistent change.
		registry
			.dispatch( blockEditorStore )
			.updateBlockAttributes( 'a', { foo: 2 } );

		expect( onChange ).toHaveBeenCalledWith(
			[ { clientId: 'a', innerBlocks: [], attributes: { foo: 2 } } ],
			expect.objectContaining( { selection: expect.any( Object ) } )
		);
		expect( onInput ).not.toHaveBeenCalled();
	} );

	it( 'reports the first change in StrictMode', () => {
		const onChange = vi.fn();
		let registry!: DataRegistry;
		const setRegistry = ( reg: DataRegistry ) => {
			registry = reg;
		};
		render(
			<TestWrapper
				setRegistry={ setRegistry }
				value={ [
					{ clientId: 'a', innerBlocks: [], attributes: { foo: 1 } },
				] }
				onChange={ onChange }
			/>,
			{ wrapper: StrictMode }
		);

		registry
			.dispatch( blockEditorStore )
			.updateBlockAttributes( 'a', { foo: 2 } );

		expect( onChange ).toHaveBeenCalledWith(
			[ { clientId: 'a', innerBlocks: [], attributes: { foo: 2 } } ],
			expect.objectContaining( { selection: expect.any( Object ) } )
		);
	} );

	it( 'should use fresh callbacks if onChange/onInput have been updated when previous changes have been made', async () => {
		const fakeBlocks = [
			{ clientId: 'a', innerBlocks: [], attributes: { foo: 1 } },
		];
		const onChange1 = vi.fn();
		const onInput = vi.fn();

		let registry!: DataRegistry;
		const setRegistry = ( reg: DataRegistry ) => {
			registry = reg;
		};

		const { rerender } = render(
			<TestWrapper
				setRegistry={ setRegistry }
				value={ fakeBlocks }
				onChange={ onChange1 }
				onInput={ onInput }
			/>
		);

		// Create a persistent change.
		registry
			.dispatch( blockEditorStore )
			.updateBlockAttributes( 'a', { foo: 2 } );

		const updatedBlocks1 = [
			{ clientId: 'a', innerBlocks: [], attributes: { foo: 2 } },
		];

		expect( onChange1 ).toHaveBeenCalledWith(
			updatedBlocks1,
			expect.objectContaining( { selection: expect.any( Object ) } )
		);

		const newBlocks = [
			{ clientId: 'b', innerBlocks: [], attributes: { foo: 1 } },
		];

		// Reset it so that we can test that it was not called after this point.
		onChange1.mockReset();
		const onChange2 = vi.fn();

		// Update the component to point at a "different entity" (e.g. different
		// blocks and onChange handler.)
		rerender(
			<TestWrapper
				setRegistry={ setRegistry }
				value={ newBlocks }
				onChange={ onChange2 }
				onInput={ onInput }
			/>
		);

		// Create a persistent change.
		registry
			.dispatch( blockEditorStore )
			.updateBlockAttributes( 'b', { foo: 3 } );

		// The first callback should not have been called.
		expect( onChange1 ).not.toHaveBeenCalled();

		// The second callback should be called with the new change.
		expect( onChange2 ).toHaveBeenCalledWith(
			[ { clientId: 'b', innerBlocks: [], attributes: { foo: 3 } } ],
			expect.objectContaining( { selection: expect.any( Object ) } )
		);
	} );

	it( 'should use fresh callbacks if onChange/onInput have been updated when no previous changes have been made', async () => {
		const fakeBlocks = [
			{ clientId: 'a', innerBlocks: [], attributes: { foo: 1 } },
		];
		const onChange1 = vi.fn();
		const onInput = vi.fn();

		let registry!: DataRegistry;
		const setRegistry = ( reg: DataRegistry ) => {
			registry = reg;
		};

		const { rerender } = render(
			<TestWrapper
				setRegistry={ setRegistry }
				value={ fakeBlocks }
				onChange={ onChange1 }
				onInput={ onInput }
			/>
		);

		const newBlocks = [
			{ clientId: 'b', innerBlocks: [], attributes: { foo: 1 } },
		];

		const onChange2 = vi.fn();

		// Update the component to point at a "different entity" (e.g. different
		// blocks and onChange handler.)
		rerender(
			<TestWrapper
				setRegistry={ setRegistry }
				value={ newBlocks }
				onChange={ onChange2 }
				onInput={ onInput }
			/>
		);

		// Create a persistent change.
		registry
			.dispatch( blockEditorStore )
			.updateBlockAttributes( 'b', { foo: 3 } );

		// The first callback should never be called in this scenario.
		expect( onChange1 ).not.toHaveBeenCalled();

		// Only the new callback should be called.
		expect( onChange2 ).toHaveBeenCalledWith(
			[ { clientId: 'b', innerBlocks: [], attributes: { foo: 3 } } ],
			expect.objectContaining( { selection: expect.any( Object ) } )
		);
	} );

	it( 'clones blocks with new internal IDs for inner block controllers', async () => {
		const originalClientId = 'original-external-id';
		const replaceInnerBlocks = vi.spyOn(
			blockEditorActions,
			'replaceInnerBlocks'
		);

		// Blocks with specific external client IDs
		const controlledBlocks = [
			{
				name: 'test/test-block',
				clientId: originalClientId,
				innerBlocks: [],
				attributes: { foo: 1 },
			},
		];

		render(
			<TestWrapper
				clientId="test-controller"
				value={ controlledBlocks }
				onChange={ vi.fn() }
				onInput={ vi.fn() }
			/>
		);

		// replaceInnerBlocks should have been called with cloned blocks
		expect( replaceInnerBlocks ).toHaveBeenCalled();
		const replacedBlocks = replaceInnerBlocks.mock.calls[ 0 ][ 1 ];

		// The internal IDs should be different from the external IDs (due to cloning)
		expect( replacedBlocks[ 0 ].clientId ).not.toBe( originalClientId );
	} );

	describe( 'controlled value with the same structure', () => {
		const block = (
			attributes: Record< string, unknown >,
			innerAttributes: Record< string, unknown > = { foo: 10 }
		): TestBlock => ( {
			name: 'test/test-block',
			clientId: 'external',
			innerBlocks: [
				{
					name: 'test/test-block',
					clientId: 'external-inner',
					innerBlocks: [],
					attributes: innerAttributes,
				},
			],
			attributes,
		} );

		function renderController() {
			let registry!: DataRegistry;
			const onChange = vi.fn();
			const onInput = vi.fn();
			const view = render(
				<TestWrapper
					clientId="controller"
					setRegistry={ ( reg: DataRegistry ) => {
						if ( ! registry ) {
							registry = reg;
							// The hook ignores changes to the clones of a
							// controller with no block in the store.
							const host: TestBlock = {
								name: 'test/test-block',
								clientId: 'controller',
								innerBlocks: [],
								attributes: {},
							};
							reg.dispatch( blockEditorStore ).resetBlocks( [
								host,
							] as Block[] );
						}
					} }
					value={ [ block( { foo: 1 } ) ] }
					onChange={ onChange }
					onInput={ onInput }
				/>
			);
			const getClones = () =>
				registry.select( blockEditorStore ).getBlocks( 'controller' );
			return { view, getClones, onChange, onInput };
		}

		it( 'updates the existing clones in place instead of re-cloning', () => {
			const replaceInnerBlocks = vi.spyOn(
				blockEditorActions,
				'replaceInnerBlocks'
			);
			const { view, getClones, onChange, onInput } = renderController();
			const [ clone ] = getClones();
			replaceInnerBlocks.mockClear();

			view.rerender(
				<TestWrapper
					clientId="controller"
					value={ [ block( { foo: 2 }, { foo: 20 } ) ] }
					onChange={ onChange }
					onInput={ onInput }
				/>
			);

			expect( replaceInnerBlocks ).not.toHaveBeenCalled();
			const [ updated ] = getClones();
			// Same clone, so nothing holding its client ID is invalidated.
			expect( updated.clientId ).toBe( clone.clientId );
			expect( updated.attributes ).toEqual( { foo: 2 } );
			expect( updated.innerBlocks[ 0 ].clientId ).toBe(
				clone.innerBlocks[ 0 ].clientId
			);
			expect( updated.innerBlocks[ 0 ].attributes ).toEqual( {
				foo: 20,
			} );
			// The change came from the entity, so it is not reported back.
			expect( onChange ).not.toHaveBeenCalled();
			expect( onInput ).not.toHaveBeenCalled();
		} );

		it( 'still re-clones when the structure changes', () => {
			const { view, getClones, onChange, onInput } = renderController();

			view.rerender(
				<TestWrapper
					clientId="controller"
					value={ [ { ...block( { foo: 1 } ), innerBlocks: [] } ] }
					onChange={ onChange }
					onInput={ onInput }
				/>
			);

			expect( getClones()[ 0 ].innerBlocks ).toHaveLength( 0 );
		} );

		// Some blocks change more than their attributes. The Custom HTML
		// block keeps its markup in `innerContent`, edited with `updateBlock`.
		it( 'still re-clones when a block field other than attributes changes', () => {
			const replaceInnerBlocks = vi.spyOn(
				blockEditorActions,
				'replaceInnerBlocks'
			);
			const { view, getClones, onChange, onInput } = renderController();
			replaceInnerBlocks.mockClear();

			view.rerender(
				<TestWrapper
					clientId="controller"
					value={ [
						{
							...block( { foo: 1 } ),
							innerContent: [ '<p>new</p>' ],
						},
					] }
					onChange={ onChange }
					onInput={ onInput }
				/>
			);

			expect( replaceInnerBlocks ).toHaveBeenCalledTimes( 1 );
			expect( getClones()[ 0 ].innerContent ).toEqual( [ '<p>new</p>' ] );
		} );

		// Removing an attribute can change more than the attribute. A
		// Navigation block without a `ref` no longer controls its inner
		// blocks, so they have to come from the value, and an update in
		// place leaves the inner blocks of a controller alone.
		it( 'still re-clones when an attribute is removed', () => {
			const replaceInnerBlocks = vi.spyOn(
				blockEditorActions,
				'replaceInnerBlocks'
			);
			const { view, onChange, onInput } = renderController();
			replaceInnerBlocks.mockClear();

			view.rerender(
				<TestWrapper
					clientId="controller"
					value={ [ block( {} ) ] }
					onChange={ onChange }
					onInput={ onInput }
				/>
			);

			expect( replaceInnerBlocks ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'controllers on one canvas', () => {
		const paragraph = (
			clientId: string,
			content: number
		): TestBlock => ( {
			name: 'test/test-block',
			clientId,
			innerBlocks: [],
			attributes: { foo: content },
		} );

		// Several controllers in one block-editor store, as on a canvas, all
		// reading the recorded selection from the same context.
		type ControllerProps = Omit< UseBlockSyncProps, 'value' > & {
			clientId: string | null;
			value: TestBlock[];
		};
		type CanvasProps = {
			setRegistry: ( registry: DataRegistry ) => void;
			selectionRef: { current?: BlockSelectionState };
			reconcilerRef: { current?: SelectionReconciler };
			controllers: ControllerProps[];
		};
		const onChangeSelection = vi.fn();
		function Controller( props: ControllerProps ) {
			useBlockSync( props as UseBlockSyncProps );
			return null;
		}
		const Canvas = withRegistryProvider(
			( props: RegistryProvidedProps ) => {
				const {
					registry,
					setRegistry,
					selectionRef,
					reconcilerRef,
					controllers,
				} = props as RegistryProvidedProps & CanvasProps;
				setRegistry( registry );
				const [ context ] = useState( () => {
					// Reconciles when the test says so, after each update,
					// instead of after the current task.
					reconcilerRef.current = createSelectionReconciler(
						registry,
						() => selectionRef.current,
						() => {}
					);
					return {
						getSelection: () => selectionRef.current,
						onChangeSelection,
						reconciler: reconcilerRef.current,
					};
				} );
				return (
					<SelectionContext.Provider value={ context }>
						{ controllers.map( ( controller ) => (
							<Controller
								key={ controller.clientId }
								{ ...controller }
							/>
						) ) }
					</SelectionContext.Provider>
				);
			}
		) as ComponentType< CanvasProps >;

		function renderCanvas( hostClientIds: string[] ) {
			let registry!: DataRegistry;
			const selectionRef: CanvasProps[ 'selectionRef' ] = {};
			const reconcilerRef: CanvasProps[ 'reconcilerRef' ] = {};
			const setRegistry = ( reg: DataRegistry ) => {
				if ( ! registry ) {
					registry = reg;
					reg.dispatch( blockEditorStore ).resetBlocks(
						hostClientIds.map( ( clientId ) =>
							paragraph( clientId, 0 )
						) as Block[]
					);
				}
			};
			const view = render(
				<Canvas
					setRegistry={ setRegistry }
					selectionRef={ selectionRef }
					reconcilerRef={ reconcilerRef }
					controllers={ [] }
				/>
			);
			const update = ( controllers: ControllerProps[] ) => {
				view.rerender(
					<Canvas
						setRegistry={ setRegistry }
						selectionRef={ selectionRef }
						reconcilerRef={ reconcilerRef }
						controllers={ controllers }
					/>
				);
				reconcilerRef.current!.flush();
			};
			const controllerMap = reconcilerRef.current!.getControllers();
			const select = () => registry.select( blockEditorStore );
			const selectBlock = ( clientId: string ) =>
				registry.dispatch( blockEditorStore ).selectBlock( clientId );
			return {
				registry,
				selectionRef,
				reconciler: reconcilerRef.current!,
				controllerMap,
				view,
				update,
				select,
				selectBlock,
			};
		}

		it( 'does not take the selection from another controller of the same entity', () => {
			const { registry, update, select, selectBlock, selectionRef } =
				renderCanvas( [ 'copy-a', 'copy-b' ] );
			let entity = [ paragraph( 'p', 1 ) ];
			const onChangeA = ( blocks: TestBlock[] ) => ( entity = blocks );
			const onChangeB = vi.fn();
			const controllers = () => [
				{
					clientId: 'copy-a',
					value: entity,
					onChange: onChangeA,
					onInput: onChangeA,
				},
				{
					clientId: 'copy-b',
					value: entity,
					onChange: onChangeB,
					onInput: onChangeB,
				},
			];
			update( controllers() );
			const [ cloneA ] = select().getBlocks( 'copy-a' );
			const [ cloneB ] = select().getBlocks( 'copy-b' );
			selectBlock( cloneA.clientId );
			selectionRef.current = {
				selectionStart: { clientId: 'p' },
				selectionEnd: { clientId: 'p' },
			};

			// Edit copy A, and hand the edited entity to both copies.
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( cloneA.clientId, { foo: 2 } );
			update( controllers() );

			// Copy B mirrors the edit onto the clone it already has.
			const [ mirrored ] = select().getBlocks( 'copy-b' );
			expect( mirrored.clientId ).toBe( cloneB.clientId );
			expect( mirrored.attributes.foo ).toBe( 2 );
			expect( select().getSelectionStart().clientId ).toBe(
				cloneA.clientId
			);
			// Copy B only mirrored the edit, so it reports nothing back.
			expect( onChangeB ).not.toHaveBeenCalled();
		} );

		// Adding a link to a Navigation block can leave the Navigation block
		// itself selected. That selection is in copy A too.
		it( 'does not take the selection when another controller of the same entity is selected', () => {
			const { registry, update, select, selectBlock, selectionRef } =
				renderCanvas( [ 'copy-a', 'copy-b' ] );
			let entity = [ paragraph( 'p', 1 ) ];
			const onChangeA = ( blocks: TestBlock[] ) => ( entity = blocks );
			const onChangeB = vi.fn();
			const controllers = () => [
				{
					clientId: 'copy-a',
					value: entity,
					onChange: onChangeA,
					onInput: onChangeA,
				},
				{
					clientId: 'copy-b',
					value: entity,
					onChange: onChangeB,
					onInput: onChangeB,
				},
			];
			update( controllers() );
			selectBlock( 'copy-a' );
			// Selecting the Navigation block records it as the selection.
			selectionRef.current = {
				selectionStart: { clientId: 'copy-a' },
				selectionEnd: { clientId: 'copy-a' },
			};

			// Add a block to copy A, and hand the new entity to both copies.
			registry
				.dispatch( blockEditorStore )
				.replaceInnerBlocks(
					'copy-a',
					[
						...select().getBlocks( 'copy-a' ),
						paragraph( 'added', 0 ) as Block,
					],
					false
				);
			update( controllers() );

			expect( select().getBlocks( 'copy-b' ) ).toHaveLength( 2 );
			expect( select().getSelectionStart().clientId ).toBe( 'copy-a' );
			expect( onChangeB ).not.toHaveBeenCalled();
		} );

		// Copy B mirrors each keystroke in copy A. History ignores that,
		// or every keystroke would start an undo level of its own.
		it( 'keeps typing in one copy in a single undo level while another copy mirrors it', () => {
			const { registry, update, select } = renderCanvas( [
				'copy-a',
				'copy-b',
			] );
			let entity = [ paragraph( 'p', 0 ) ];
			const reports: string[] = [];
			const controllers = () => [
				{
					clientId: 'copy-a',
					value: entity,
					onChange: ( blocks: TestBlock[] ) => {
						reports.push( 'change' );
						entity = blocks;
					},
					onInput: ( blocks: TestBlock[] ) => {
						reports.push( 'input' );
						entity = blocks;
					},
				},
				{
					clientId: 'copy-b',
					value: entity,
					onChange: vi.fn(),
					onInput: vi.fn(),
				},
			];
			update( controllers() );
			const [ cloneA ] = select().getBlocks( 'copy-a' );

			for ( const foo of [ 1, 2, 3 ] ) {
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( cloneA.clientId, { foo } );
				update( controllers() );
			}

			// The first keystroke opens an undo level and the rest join it.
			expect( reports ).toEqual( [ 'change', 'input', 'input' ] );
			expect( select().getBlocks( 'copy-b' )[ 0 ].attributes.foo ).toBe(
				3
			);
		} );

		// Moving a block in one copy hands the other copy the same blocks
		// in another order. Updating its clones in place would leave each
		// mapped to the block that used to be there, so that an edit to one
		// would be reported as an edit to another.
		it( 're-clones when the blocks are reordered', () => {
			const { registry, update, select } = renderCanvas( [ 'copy' ] );
			const onChange = vi.fn();
			const first = paragraph( 'first', 1 );
			const second = paragraph( 'second', 1 );
			update( [
				{ clientId: 'copy', value: [ first, second ], onChange },
			] );

			update( [
				{ clientId: 'copy', value: [ second, first ], onChange },
			] );
			const [ clone ] = select().getBlocks( 'copy' );
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clone.clientId, { foo: 2 } );

			expect( onChange ).toHaveBeenCalledWith(
				[
					expect.objectContaining( {
						clientId: 'second',
						attributes: { foo: 2 },
					} ),
					expect.objectContaining( {
						clientId: 'first',
						attributes: { foo: 1 },
					} ),
				],
				expect.anything()
			);
		} );

		it( 'does not report changes from nested controllers when the root blocks are replaced with equal ones', () => {
			const { update, select } = renderCanvas( [] );
			const onChange = vi.fn();
			const onInput = vi.fn();
			const root = {
				clientId: null,
				value: [ paragraph( 'template-part', 0 ) ],
			};
			const templatePart = {
				clientId: 'template-part',
				value: [ paragraph( 'navigation', 0 ) ],
				onChange,
				onInput,
			};
			update( [ root, templatePart ] );
			const [ navigation ] = select().getBlocks( 'template-part' );
			const menu = {
				clientId: navigation.clientId,
				value: [ paragraph( 'link', 0 ) ],
				onChange,
				onInput,
			};
			update( [ root, templatePart, menu ] );

			update( [
				{ ...root, value: [ paragraph( 'template-part', 0 ) ] },
				templatePart,
				menu,
			] );

			expect( onChange ).not.toHaveBeenCalled();
			expect( onInput ).not.toHaveBeenCalled();
			expect( select().getBlocks( 'template-part' )[ 0 ].clientId ).toBe(
				navigation.clientId
			);
		} );

		it( 'reports a nested selection and edit once, with external client IDs', () => {
			const { registry, update, select, selectBlock } = renderCanvas(
				[]
			);
			const onRootChange = vi.fn();
			const onChange = vi.fn();
			update( [
				{
					clientId: null,
					value: [ paragraph( 'host', 0 ) ],
					onChange: onRootChange,
					onInput: onRootChange,
				},
				{
					clientId: 'host',
					value: [
						{
							...paragraph( 'parent', 0 ),
							innerBlocks: [ paragraph( 'child', 1 ) ],
						},
					],
					onChange,
					onInput: onChange,
				},
			] );
			const [ parentClone ] = select().getBlocks( 'host' );
			const [ childClone ] = parentClone.innerBlocks;
			const selection = {
				selectionStart: { clientId: 'child' },
				selectionEnd: { clientId: 'child' },
			};

			selectBlock( childClone.clientId );

			expect( onChangeSelection ).toHaveBeenCalledTimes( 1 );
			expect( onChangeSelection ).toHaveBeenCalledWith(
				expect.objectContaining( selection )
			);

			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( childClone.clientId, { foo: 2 } );

			expect( onChange ).toHaveBeenCalledTimes( 1 );
			expect( onChange ).toHaveBeenCalledWith(
				[
					expect.objectContaining( {
						clientId: 'parent',
						innerBlocks: [
							expect.objectContaining( {
								clientId: 'child',
								attributes: { foo: 2 },
							} ),
						],
					} ),
				],
				{ selection: expect.objectContaining( selection ) }
			);
			expect( onRootChange ).not.toHaveBeenCalled();
		} );

		// Reporting the removal would empty the entity itself, such as a shared Template Part.
		it( 'does not report a change to the entity of a removed host block', () => {
			const { registry, update } = renderCanvas( [] );
			const onRootChange = vi.fn();
			const onNestedChange = vi.fn();
			update( [
				{
					clientId: null,
					value: [ paragraph( 'text', 0 ), paragraph( 'host', 0 ) ],
					onChange: onRootChange,
				},
				{
					clientId: 'host',
					value: [ paragraph( 'nested', 0 ) ],
					onChange: onNestedChange,
					onInput: onNestedChange,
				},
			] );

			registry.dispatch( blockEditorStore ).removeBlock( 'host' );

			expect( onRootChange ).toHaveBeenCalledWith(
				[ expect.objectContaining( { clientId: 'text' } ) ],
				expect.anything()
			);
			expect( onNestedChange ).not.toHaveBeenCalled();
		} );

		it( 'keeps typing in the root in a single undo level when a nested controller mounts', () => {
			const { registry, update } = renderCanvas( [] );
			const reports: string[] = [];
			const root = {
				clientId: null,
				value: [ paragraph( 'text', 0 ), paragraph( 'host', 0 ) ],
				onChange: () => reports.push( 'change' ),
				onInput: () => reports.push( 'input' ),
			};
			const type = ( foo: number ) =>
				registry
					.dispatch( blockEditorStore )
					.updateBlockAttributes( 'text', { foo } );
			update( [ root ] );

			type( 1 );
			update( [
				root,
				{ clientId: 'host', value: [ paragraph( 'nested', 0 ) ] },
			] );
			type( 2 );

			expect( reports ).toEqual( [ 'change', 'input' ] );
		} );

		// Re-cloning would drop the latest block, or remount the one being typed in.
		it( 'keeps its clones when the values of several edits come back late', () => {
			const { registry, update, select } = renderCanvas( [ 'host' ] );
			const onChange = vi.fn();
			const updateValue = ( value: TestBlock[] ) =>
				update( [ { clientId: 'host', value, onChange } ] );
			updateValue( [ paragraph( 'p', 0 ) ] );

			for ( const clientId of [ 'first', 'second' ] ) {
				registry
					.dispatch( blockEditorStore )
					.replaceInnerBlocks(
						'host',
						[
							...select().getBlocks( 'host' ),
							paragraph( clientId, 0 ) as Block,
						],
						false
					);
			}
			const clientIds = select().getBlockOrder( 'host' );
			const [ [ firstValue ], [ secondValue ] ] = onChange.mock.calls;

			updateValue( firstValue );
			expect( select().getBlockOrder( 'host' ) ).toEqual( clientIds );
			updateValue( secondValue );
			expect( select().getBlockOrder( 'host' ) ).toEqual( clientIds );
		} );

		// An undo in the outer controller, while the caret sits in a
		// controller nested inside it, such as a synced pattern inside Post
		// Content. Re-cloning replaces the nested host, and the block the
		// caret was in with it, so the selection has to be repaired.
		it.each( [
			[ 'updates its clones in place', [], true ],
			[
				're-clones, replacing the nested block',
				[ paragraph( 'added', 0 ) ],
				false,
			],
		] )(
			'restores the selection when the caret is in a nested controller and the outer one %s',
			( _, addedBlocks, keepsClones ) => {
				const { update, select, selectBlock, selectionRef } =
					renderCanvas( [ 'outer' ] );
				const outerBlock = paragraph( 'outer-block', 1 );
				const nestedHost = paragraph( 'nested-host', 0 );
				const outer = {
					clientId: 'outer',
					value: [ outerBlock, nestedHost ],
				};
				update( [ outer ] );
				const [ , nestedHostClone ] = select().getBlocks( 'outer' );
				const nested = {
					clientId: nestedHostClone.clientId,
					value: [ paragraph( 'nested-block', 1 ) ],
				};
				update( [ outer, nested ] );
				const [ outerBlockCloneBefore ] = select().getBlocks( 'outer' );
				selectBlock(
					select().getBlocks( nestedHostClone.clientId )[ 0 ].clientId
				);

				// The undo reverts the outer block and records the
				// selection in it.
				selectionRef.current = {
					selectionStart: { clientId: 'outer-block' },
					selectionEnd: { clientId: 'outer-block' },
				};
				update( [
					{
						...outer,
						value: [
							paragraph( 'outer-block', 0 ),
							nestedHost,
							...addedBlocks,
						],
					},
					nested,
				] );

				const [ outerBlockClone ] = select().getBlocks( 'outer' );
				expect( outerBlockClone.attributes.foo ).toBe( 0 );
				expect(
					outerBlockClone.clientId === outerBlockCloneBefore.clientId
				).toBe( keepsClones );
				expect( select().getSelectionStart().clientId ).toBe(
					outerBlockClone.clientId
				);
			}
		);

		it( 'keeps the selection inside a nested controller when the root blocks change', () => {
			const { update, select, selectBlock } = renderCanvas( [] );
			const root = {
				clientId: null,
				value: [ paragraph( 'text', 1 ), paragraph( 'host', 0 ) ],
			};
			const nested = {
				clientId: 'host',
				value: [ paragraph( 'nested', 1 ) ],
			};
			update( [ root, nested ] );
			const [ clone ] = select().getBlocks( 'host' );
			selectBlock( clone.clientId );

			update( [
				{
					...root,
					value: [ paragraph( 'text', 2 ), paragraph( 'host', 0 ) ],
				},
				nested,
			] );

			expect( select().getSelectedBlockClientId() ).toBe(
				clone.clientId
			);
		} );

		// Post Content inside a Template Part, with the caret on Post Title
		// next to it in the same Template Part. Only another block of the
		// same type renders the same entity.
		it( 'restores the selection when the caret is in a controller of another type', () => {
			const { update, select, selectBlock, selectionRef } = renderCanvas(
				[ 'part' ]
			);
			const contentHost = {
				...paragraph( 'content-host', 0 ),
				name: 'test/other-block',
			};
			const part = {
				clientId: 'part',
				value: [ paragraph( 'title', 0 ), contentHost ],
			};
			update( [ part ] );
			const [ titleClone, contentHostClone ] =
				select().getBlocks( 'part' );
			const content = {
				clientId: contentHostClone.clientId,
				value: [ paragraph( 'content-block', 1 ) ],
			};
			update( [ part, content ] );
			selectBlock( titleClone.clientId );

			// The undo reverts the content block and records the selection
			// in it.
			selectionRef.current = {
				selectionStart: { clientId: 'content-block' },
				selectionEnd: { clientId: 'content-block' },
			};
			update( [
				part,
				{ ...content, value: [ paragraph( 'content-block', 0 ) ] },
			] );

			const [ contentBlockClone ] = select().getBlocks(
				contentHostClone.clientId
			);
			expect( contentBlockClone.attributes.foo ).toBe( 0 );
			expect( select().getSelectionStart().clientId ).toBe(
				contentBlockClone.clientId
			);
		} );

		// The undo level that typing opens starts from the selection the
		// last undo restored, so undoing it hands back that same selection
		// object.
		it( 'restores a selection again when an undo returns to it', () => {
			const { registry, update, select, selectionRef } = renderCanvas( [
				'outer',
			] );
			let entity = [ paragraph( 'p', 1 ) ];
			const onChange = ( blocks: TestBlock[] ) => ( entity = blocks );
			const controllers = () => [
				{
					clientId: 'outer',
					value: entity,
					onChange,
					onInput: onChange,
				},
			];
			update( controllers() );
			const clone = () => select().getBlocks( 'outer' )[ 0 ];
			const caret = ( clientId: string, offset: number ) => ( {
				clientId,
				attributeKey: 'foo',
				offset,
			} );

			// The first undo.
			const restored = {
				selectionStart: caret( 'p', 5 ),
				selectionEnd: caret( 'p', 5 ),
			};
			selectionRef.current = restored;
			entity = [ paragraph( 'p', 2 ) ];
			update( controllers() );
			expect( select().getSelectionStart() ).toEqual(
				caret( clone().clientId, 5 )
			);

			// Typing moves the caret on.
			registry
				.dispatch( blockEditorStore )
				.selectionChange( clone().clientId, 'foo', 8, 8 );
			registry
				.dispatch( blockEditorStore )
				.updateBlockAttributes( clone().clientId, { foo: 3 } );
			selectionRef.current = {
				selectionStart: caret( 'p', 8 ),
				selectionEnd: caret( 'p', 8 ),
			};
			update( controllers() );

			// The second undo.
			selectionRef.current = restored;
			entity = [ paragraph( 'p', 2 ) ];
			update( controllers() );
			expect( clone().attributes.foo ).toBe( 2 );
			expect( select().getSelectionStart() ).toEqual(
				caret( clone().clientId, 5 )
			);
		} );

		/*
		 * Copies of one entity, each a controller with its host block on the
		 * canvas. They are rendered, and so synced, in `syncOrder`, which
		 * can differ from their order on the canvas. Every copy reports its
		 * changes to the entity and records the selection it reports, as
		 * the entity's edits do.
		 */
		function renderCopies( canvasOrder: string[], blocks: TestBlock[] ) {
			const view = renderCanvas( canvasOrder );
			const entity = { blocks };
			const report: UseBlockSyncProps[ 'onChange' ] = (
				reported,
				{ selection }
			) => {
				entity.blocks = reported as TestBlock[];
				view.selectionRef.current = selection;
			};
			const sync = ( syncOrder: string[] ) =>
				view.update(
					syncOrder.map( ( clientId ) => ( {
						clientId,
						value: entity.blocks,
						onChange: report,
						onInput: report,
					} ) )
				);
			const cloneOf = ( copy: string, index: number ) =>
				view.select().getBlocks( copy )[ index ].clientId;
			// An undo: the entity goes back to `reverted`, recording
			// `recorded` as the selection.
			const undo = (
				reverted: TestBlock[],
				recorded: BlockSelectionState,
				syncOrder: string[]
			) => {
				entity.blocks = reverted;
				view.selectionRef.current = recorded;
				vi.mocked( blockEditorActions.resetSelection ).mockClear();
				sync( syncOrder );
			};
			return { ...view, entity, sync, cloneOf, undo };
		}

		function permutations< T >( items: T[] ): T[][] {
			if ( items.length <= 1 ) {
				return [ items ];
			}
			return items.flatMap( ( item, index ) =>
				permutations( [
					...items.slice( 0, index ),
					...items.slice( index + 1 ),
				] ).map( ( rest ) => [ item, ...rest ] )
			);
		}

		const caret = ( clientId: string, offset: number ) => ( {
			clientId,
			attributeKey: 'foo',
			offset,
		} );

		// The recorded selection of a canvas showing another entity's
		// blocks, such as a Navigation menu, is the one the canvas last
		// reported, such as a click. Typing in one copy changes the menu, not
		// that record, so the record falls behind the caret. The other copy
		// mirroring the typing must not pull the caret back to the click.
		it( 'leaves the caret alone while typing after a reported click', () => {
			const { registry, sync, cloneOf, select, selectionRef } =
				renderCopies( [ 'copy-a', 'copy-b' ], [ paragraph( 'p', 1 ) ] );
			const { selectionChange, updateBlockAttributes } =
				registry.dispatch( blockEditorStore );
			sync( [ 'copy-a', 'copy-b' ] );

			selectionChange( cloneOf( 'copy-a', 0 ), 'foo', 0, 0 );
			const click = {
				selectionStart: caret( 'p', 0 ),
				selectionEnd: caret( 'p', 0 ),
			};
			selectionRef.current = click;
			vi.mocked( blockEditorActions.resetSelection ).mockClear();

			selectionChange( cloneOf( 'copy-a', 0 ), 'foo', 3, 3 );
			updateBlockAttributes( cloneOf( 'copy-a', 0 ), { foo: 2 } );
			selectionRef.current = click;
			sync( [ 'copy-a', 'copy-b' ] );

			expect( select().getBlocks( 'copy-b' )[ 0 ].attributes.foo ).toBe(
				2
			);
			expect( blockEditorActions.resetSelection ).not.toHaveBeenCalled();
			expect( select().getSelectionStart() ).toEqual(
				caret( cloneOf( 'copy-a', 0 ), 3 )
			);
		} );

		describe( 'one controller restores a recorded selection', () => {
			// Two and three copies of one entity, with the caret recorded in
			// the same block at another offset or in another block, and with
			// attributes changing only, so that every copy updates its
			// clones in place.
			const cases = [ 2, 3 ].flatMap( ( count ) => {
				const copies = [ 'copy-a', 'copy-b', 'copy-c' ].slice(
					0,
					count
				);
				return permutations( copies ).flatMap( ( syncOrder ) =>
					[
						[ 'the same block, another offset', 0 ],
						[ 'another block', 1 ],
					].map( ( [ what, recordedIndex ] ) => ( {
						count,
						syncOrder,
						what: what as string,
						recordedIndex: recordedIndex as number,
					} ) )
				);
			} );

			it.each( cases )(
				'$count copies synced as $syncOrder, recording $what: only the copy holding the caret resets it',
				( { syncOrder, recordedIndex } ) => {
					const copies = [ ...syncOrder ].sort();
					const holder = copies[ copies.length - 1 ];
					const { registry, sync, cloneOf, undo, select } =
						renderCopies( copies, [
							paragraph( 'p', 1 ),
							paragraph( 'q', 1 ),
						] );
					sync( syncOrder );
					registry
						.dispatch( blockEditorStore )
						.selectionChange( cloneOf( holder, 0 ), 'foo', 1, 1 );

					const recordedId = [ 'p', 'q' ][ recordedIndex ];
					undo(
						[ paragraph( 'p', 2 ), paragraph( 'q', 2 ) ],
						{
							selectionStart: caret( recordedId, 3 ),
							selectionEnd: caret( recordedId, 3 ),
						},
						syncOrder
					);

					expect(
						blockEditorActions.resetSelection
					).toHaveBeenCalledTimes( 1 );
					expect( select().getSelectionStart() ).toEqual(
						caret( cloneOf( holder, recordedIndex ), 3 )
					);
				}
			);

			it( 'resets nothing when the caret already is where the record puts it', () => {
				const { registry, sync, cloneOf, undo, select } = renderCopies(
					[ 'copy-a', 'copy-b' ],
					[ paragraph( 'p', 1 ) ]
				);
				sync( [ 'copy-a', 'copy-b' ] );
				registry
					.dispatch( blockEditorStore )
					.selectionChange( cloneOf( 'copy-b', 0 ), 'foo', 3, 3 );

				undo(
					[ paragraph( 'p', 2 ) ],
					{
						selectionStart: caret( 'p', 3 ),
						selectionEnd: caret( 'p', 3 ),
					},
					[ 'copy-a', 'copy-b' ]
				);

				expect(
					blockEditorActions.resetSelection
				).not.toHaveBeenCalled();
				expect( select().getSelectionStart() ).toEqual(
					caret( cloneOf( 'copy-b', 0 ), 3 )
				);
			} );
		} );

		// A structural change in copy A, then its undo, whichever copy
		// comes first on the canvas and whichever syncs first.
		describe( 'structural changes in one copy', () => {
			const edits: Array<
				[
					string,
					(
						registry: DataRegistry,
						cloneOf: ( copy: string, index: number ) => string
					) => void,
				]
			> = [
				[
					'adds a block',
					// As the Navigation block's appender does: the new block
					// is added and selected in one change.
					( registry ) =>
						registry.batch( () => {
							const { getBlocks } =
								registry.select( blockEditorStore );
							const { replaceInnerBlocks, selectBlock } =
								registry.dispatch( blockEditorStore );
							const [ p, q ] = getBlocks( 'copy-a' );
							replaceInnerBlocks( 'copy-a', [
								p,
								paragraph( 'added', 0 ) as Block,
								q,
							] );
							selectBlock( 'added' );
						} ),
				],
				[
					'removes a block',
					( registry, cloneOf ) =>
						registry
							.dispatch( blockEditorStore )
							.removeBlock( cloneOf( 'copy-a', 1 ), true ),
				],
				[
					'moves a block',
					( registry, cloneOf ) =>
						registry
							.dispatch( blockEditorStore )
							.moveBlocksDown(
								[ cloneOf( 'copy-a', 0 ) ],
								'copy-a'
							),
				],
			];
			const cases = edits.flatMap( ( [ name, edit ] ) =>
				[
					[ 'copy-a', 'copy-b' ],
					[ 'copy-b', 'copy-a' ],
				].flatMap( ( canvasOrder ) =>
					[
						[ 'copy-a', 'copy-b' ],
						[ 'copy-b', 'copy-a' ],
					].map( ( syncOrder ) => ( {
						name,
						edit,
						canvasOrder,
						syncOrder,
					} ) )
				)
			);

			it.each( cases )(
				'copy A $name, canvas $canvasOrder, synced $syncOrder',
				( { name, edit, canvasOrder, syncOrder } ) => {
					const original = [
						paragraph( 'p', 1 ),
						paragraph( 'q', 1 ),
					];
					const {
						registry,
						sync,
						cloneOf,
						undo,
						select,
						selectionRef,
					} = renderCopies( canvasOrder, original );
					sync( syncOrder );
					registry
						.dispatch( blockEditorStore )
						.selectionChange( cloneOf( 'copy-a', 1 ), 'foo', 1, 1 );
					// What the edit records as the selection before it.
					const before = {
						selectionStart: caret( 'q', 1 ),
						selectionEnd: caret( 'q', 1 ),
					};

					edit( registry, cloneOf );
					const afterEdit = select().getSelectionStart().clientId!;
					sync( syncOrder );

					// The selection stays where the edit left it, in A.
					expect( select().getSelectionStart().clientId ).toBe(
						afterEdit
					);
					expect( select().getBlockParents( afterEdit ) ).toContain(
						'copy-a'
					);
					expect(
						selectionRef.current?.selectionStart
					).toBeDefined();

					undo( original, before, syncOrder );

					// The undo puts the selection back in A, where it was
					// just before the edit: on its clone of q, or on its
					// clone of p when removing q first selected p.
					expect(
						blockEditorActions.resetSelection
					).toHaveBeenCalledTimes( 1 );
					const [ pInA, qInA ] = select().getBlocks( 'copy-a' );
					expect( qInA.attributes.foo ).toBe( 1 );
					expect( select().getSelectionStart() ).toEqual(
						name === 'removes a block'
							? { clientId: pInA.clientId }
							: caret( qInA.clientId, 1 )
					);
				}
			);
		} );

		/*
		 * Every controller tells the canvas where the selection was before
		 * and after each edit it sends out. An undo or a redo gives the
		 * controller one of those values back, and the selection returns to
		 * the copy that was edited, wherever the caret is by then.
		 */
		describe( 'undo and redo return the selection to the edited copy', () => {
			const orders = [
				[ 'copy-a', 'copy-b' ],
				[ 'copy-b', 'copy-a' ],
			];
			const cases = orders.flatMap( ( canvasOrder ) =>
				orders.map( ( syncOrder ) => ( { canvasOrder, syncOrder } ) )
			);

			it.each( cases )(
				'in a copy of the same entity, canvas $canvasOrder, synced $syncOrder',
				( { canvasOrder, syncOrder } ) => {
					const original = [
						paragraph( 'p', 1 ),
						paragraph( 'q', 1 ),
					];
					const { registry, sync, cloneOf, undo, select, entity } =
						renderCopies( canvasOrder, original );
					sync( syncOrder );
					const { selectionChange, updateBlockAttributes } =
						registry.dispatch( blockEditorStore );

					// Type in A.
					selectionChange( cloneOf( 'copy-a', 1 ), 'foo', 1, 1 );
					registry.batch( () => {
						updateBlockAttributes( cloneOf( 'copy-a', 1 ), {
							foo: 2,
						} );
						selectionChange( cloneOf( 'copy-a', 1 ), 'foo', 2, 2 );
					} );
					const typed = entity.blocks;
					sync( syncOrder );

					// Click into B, which the root entity records.
					selectionChange( cloneOf( 'copy-b', 0 ), 'foo', 0, 0 );
					const inB = {
						selectionStart: caret( 'p', 0 ),
						selectionEnd: caret( 'p', 0 ),
					};

					undo( original, inB, syncOrder );
					expect(
						blockEditorActions.resetSelection
					).toHaveBeenCalledTimes( 1 );
					expect( select().getSelectionStart() ).toEqual(
						caret( cloneOf( 'copy-a', 1 ), 1 )
					);

					// Click into B again, then redo.
					selectionChange( cloneOf( 'copy-b', 0 ), 'foo', 0, 0 );
					undo( typed, inB, syncOrder );
					expect(
						blockEditorActions.resetSelection
					).toHaveBeenCalledTimes( 1 );
					expect( select().getSelectionStart() ).toEqual(
						caret( cloneOf( 'copy-a', 1 ), 2 )
					);
				}
			);

			// A value is where one edit ended and where the next one
			// started: a redo to it goes to the first, an undo back to it to
			// the second.
			it( 'puts the caret where the redone edit ended, not where the next one started', () => {
				const original = [ paragraph( 'p', 1 ), paragraph( 'q', 1 ) ];
				const { registry, sync, cloneOf, undo, select, entity } =
					renderCopies( [ 'copy-a' ], original );
				const syncOrder = [ 'copy-a' ];
				sync( syncOrder );
				const { selectionChange, updateBlockAttributes } =
					registry.dispatch( blockEditorStore );
				const typeIn = ( index: number ) => {
					selectionChange( cloneOf( 'copy-a', index ), 'foo', 1, 1 );
					registry.batch( () => {
						updateBlockAttributes( cloneOf( 'copy-a', index ), {
							foo: 2,
						} );
						selectionChange(
							cloneOf( 'copy-a', index ),
							'foo',
							2,
							2
						);
					} );
					sync( syncOrder );
					return entity.blocks;
				};
				const recordedCaret = (
					clientId: string,
					offset: number
				) => ( {
					selectionStart: caret( clientId, offset ),
					selectionEnd: caret( clientId, offset ),
				} );

				// Type in the first paragraph, then in the second.
				const typedFirst = typeIn( 0 );
				const typedSecond = typeIn( 1 );

				// Undo both: each puts the caret where its edit started.
				undo( typedFirst, recordedCaret( 'q', 1 ), syncOrder );
				expect( select().getSelectionStart() ).toEqual(
					caret( cloneOf( 'copy-a', 1 ), 1 )
				);
				undo( original, recordedCaret( 'p', 1 ), syncOrder );
				expect( select().getSelectionStart() ).toEqual(
					caret( cloneOf( 'copy-a', 0 ), 1 )
				);

				// Redo both: each puts the caret where its edit ended.
				undo( typedFirst, recordedCaret( 'p', 2 ), syncOrder );
				expect( select().getSelectionStart() ).toEqual(
					caret( cloneOf( 'copy-a', 0 ), 2 )
				);
				undo( typedSecond, recordedCaret( 'q', 2 ), syncOrder );
				expect( select().getSelectionStart() ).toEqual(
					caret( cloneOf( 'copy-a', 1 ), 2 )
				);
			} );

			// The same as above, but with the two edits made in different
			// copies. The value between the two edits is where copy A's edit
			// ended and where copy B's edit started, so it has to keep a
			// selection for each copy: a redo to it goes back to copy A.
			it.each( cases )(
				'puts the caret where the redone edit ended when the next edit was in another copy, canvas $canvasOrder, synced $syncOrder',
				( { canvasOrder, syncOrder } ) => {
					const original = [
						paragraph( 'p', 1 ),
						paragraph( 'q', 1 ),
					];
					const { registry, sync, cloneOf, undo, select, entity } =
						renderCopies( canvasOrder, original );
					sync( syncOrder );
					const { selectionChange, updateBlockAttributes } =
						registry.dispatch( blockEditorStore );
					const typeIn = ( copy: string, index: number ) => {
						selectionChange( cloneOf( copy, index ), 'foo', 1, 1 );
						registry.batch( () => {
							updateBlockAttributes( cloneOf( copy, index ), {
								foo: 2,
							} );
							selectionChange(
								cloneOf( copy, index ),
								'foo',
								2,
								2
							);
						} );
						sync( syncOrder );
						return entity.blocks;
					};
					const recordedCaret = (
						clientId: string,
						offset: number
					) => ( {
						selectionStart: caret( clientId, offset ),
						selectionEnd: caret( clientId, offset ),
					} );

					// Type in p in copy A, then in q in copy B.
					const typedInA = typeIn( 'copy-a', 0 );
					typeIn( 'copy-b', 1 );

					// Undo both: each puts the caret where its edit started,
					// in the copy it was made in.
					undo( typedInA, recordedCaret( 'q', 1 ), syncOrder );
					expect( select().getSelectionStart() ).toEqual(
						caret( cloneOf( 'copy-b', 1 ), 1 )
					);
					undo( original, recordedCaret( 'p', 1 ), syncOrder );
					expect( select().getSelectionStart() ).toEqual(
						caret( cloneOf( 'copy-a', 0 ), 1 )
					);

					// Redo the first edit: the caret goes back to where it
					// ended, in copy A, not to where copy B's edit started.
					undo( typedInA, recordedCaret( 'p', 2 ), syncOrder );
					expect( select().getSelectionStart() ).toEqual(
						caret( cloneOf( 'copy-a', 0 ), 2 )
					);
				}
			);

			it( 'leaves the caret alone when another copy mirrors a keystroke late', () => {
				const original = [ paragraph( 'p', 1 ) ];
				const { registry, sync, cloneOf, select, entity, update } =
					renderCopies( [ 'copy-a', 'copy-b' ], original );
				const report = ( blocks: TestBlock[] ) =>
					( entity.blocks = blocks );
				sync( [ 'copy-a', 'copy-b' ] );
				const { selectionChange, updateBlockAttributes } =
					registry.dispatch( blockEditorStore );
				const typeInA = ( value: number ) =>
					registry.batch( () => {
						updateBlockAttributes( cloneOf( 'copy-a', 0 ), {
							foo: value,
						} );
						selectionChange(
							cloneOf( 'copy-a', 0 ),
							'foo',
							value,
							value
						);
					} );

				selectionChange( cloneOf( 'copy-a', 0 ), 'foo', 1, 1 );
				typeInA( 2 );
				const firstKeystroke = entity.blocks;
				typeInA( 3 );

				// B catches up with the first keystroke only.
				vi.mocked( blockEditorActions.resetSelection ).mockClear();
				update( [
					{
						clientId: 'copy-a',
						value: entity.blocks,
						onChange: report,
						onInput: report,
					},
					{
						clientId: 'copy-b',
						value: firstKeystroke,
						onChange: report,
						onInput: report,
					},
				] );
				expect(
					blockEditorActions.resetSelection
				).not.toHaveBeenCalled();
				expect( select().getSelectionStart() ).toEqual(
					caret( cloneOf( 'copy-a', 0 ), 3 )
				);
			} );

			it.each( orders )(
				'in a controller of another entity, canvas %s, %s',
				( ...canvasOrder ) => {
					const { registry, update, select, selectionRef } =
						renderCanvas( canvasOrder );
					const original = [ paragraph( 'q', 1 ) ];
					let entityA = original;
					let entityB = [ paragraph( 'r', 1 ) ];
					const controllers = () => [
						{
							clientId: 'copy-a',
							value: entityA,
							onChange: ( blocks: TestBlock[] ) =>
								( entityA = blocks ),
							onInput: ( blocks: TestBlock[] ) =>
								( entityA = blocks ),
						},
						{
							clientId: 'copy-b',
							value: entityB,
							onChange: ( blocks: TestBlock[] ) =>
								( entityB = blocks ),
							onInput: ( blocks: TestBlock[] ) =>
								( entityB = blocks ),
						},
					];
					update( controllers() );
					const cloneIn = ( copy: string ) =>
						select().getBlocks( copy )[ 0 ].clientId;
					const { selectionChange, updateBlockAttributes } =
						registry.dispatch( blockEditorStore );

					// Type in A.
					selectionChange( cloneIn( 'copy-a' ), 'foo', 1, 1 );
					registry.batch( () => {
						updateBlockAttributes( cloneIn( 'copy-a' ), {
							foo: 2,
						} );
						selectionChange( cloneIn( 'copy-a' ), 'foo', 2, 2 );
					} );
					update( controllers() );

					// Click into B. Only the root entity records it.
					selectionChange( cloneIn( 'copy-b' ), 'foo', 0, 0 );
					selectionRef.current = {
						selectionStart: caret( 'r', 0 ),
						selectionEnd: caret( 'r', 0 ),
					};

					// Undo the typing in A's entity.
					vi.mocked( blockEditorActions.resetSelection ).mockClear();
					entityA = original;
					update( controllers() );
					expect( select().getBlocks( 'copy-a' )[ 0 ] ).toMatchObject(
						{ attributes: { foo: 1 } }
					);
					expect(
						blockEditorActions.resetSelection
					).toHaveBeenCalledTimes( 1 );
					expect( select().getSelectionStart() ).toEqual(
						caret( cloneIn( 'copy-a' ), 1 )
					);
				}
			);
		} );

		/*
		 * An undo with the caret in another controller of the same block
		 * type, with the reverted value applied in place or by re-cloning
		 * the blocks. Each copy here has an entity of its own. The edit made before the undo
		 * is already in the values the copies start with; the undo hands
		 * each copy its reverted value and records the selection from
		 * before the edit.
		 */
		describe( 'undo with the caret in another controller of the same type', () => {
			const orders = [
				[ 'copy-a', 'copy-b' ],
				[ 'copy-b', 'copy-a' ],
			];
			const cases = orders.flatMap( ( canvasOrder ) =>
				orders.flatMap( ( syncOrder ) =>
					[ 'in place', 're-cloning' ].map( ( kind ) => ( {
						canvasOrder,
						syncOrder,
						kind,
					} ) )
				)
			);

			function setUp(
				canvasOrder: string[],
				entities: Record< string, TestBlock[] >
			) {
				const view = renderCanvas( canvasOrder );
				const values = { ...entities };
				const sync = ( syncOrder: string[] ) =>
					view.update(
						syncOrder.map( ( clientId ) => ( {
							clientId,
							value: values[ clientId ],
						} ) )
					);
				const cloneOf = ( copy: string, index: number ) =>
					view.select().getBlocks( copy )[ index ].clientId;
				return { ...view, values, sync, cloneOf };
			}

			// Two Navigation blocks on two menus, or the Post Content of
			// two posts: type in A, click into B, undo. Only A can show
			// the block the undo selects, so the caret has to go back to A.
			it.each( cases )(
				'different entities, $kind undo, canvas $canvasOrder, synced $syncOrder: the caret goes back to A',
				( { canvasOrder, syncOrder, kind } ) => {
					const typed =
						kind === 'in place'
							? [ paragraph( 'm1', 2 ) ]
							: [ paragraph( 'm1', 2 ), paragraph( 'added', 0 ) ];
					const {
						registry,
						values,
						sync,
						cloneOf,
						select,
						selectionRef,
					} = setUp( canvasOrder, {
						'copy-a': typed,
						'copy-b': [ paragraph( 'm2', 1 ) ],
					} );
					sync( syncOrder );
					registry
						.dispatch( blockEditorStore )
						.selectionChange( cloneOf( 'copy-b', 0 ), 'foo', 0, 0 );

					values[ 'copy-a' ] = [ paragraph( 'm1', 1 ) ];
					selectionRef.current = {
						selectionStart: caret( 'm1', 1 ),
						selectionEnd: caret( 'm1', 1 ),
					};
					vi.mocked( blockEditorActions.resetSelection ).mockClear();
					sync( syncOrder );

					expect(
						select().getBlocks( 'copy-a' )[ 0 ].attributes.foo
					).toBe( 1 );
					expect(
						blockEditorActions.resetSelection
					).toHaveBeenCalledTimes( 1 );
					expect( select().getSelectionStart() ).toEqual(
						caret( cloneOf( 'copy-a', 0 ), 1 )
					);
				}
			);

			// Two copies of one entity. Type in A, click into B, undo.
			// The text reverts in both and the caret stays in B, on the
			// reverted block.
			it.each(
				cases.flatMap( ( c ) =>
					[ 'the same block', 'another block' ].map(
						( clicked ) => ( {
							...c,
							clicked,
						} )
					)
				)
			)(
				'same entity, $kind undo, clicked $clicked in B, canvas $canvasOrder, synced $syncOrder: the caret lands in B',
				( { canvasOrder, syncOrder, kind, clicked } ) => {
					const typed =
						kind === 'in place'
							? [ paragraph( 'p', 2 ), paragraph( 'q', 1 ) ]
							: [
									paragraph( 'p', 2 ),
									paragraph( 'q', 1 ),
									paragraph( 'added', 0 ),
								];
					const {
						registry,
						values,
						sync,
						cloneOf,
						select,
						selectionRef,
					} = setUp( canvasOrder, {
						'copy-a': typed,
						'copy-b': typed,
					} );
					sync( syncOrder );
					registry
						.dispatch( blockEditorStore )
						.selectionChange(
							cloneOf(
								'copy-b',
								clicked === 'the same block' ? 0 : 1
							),
							'foo',
							0,
							0
						);

					const reverted = [
						paragraph( 'p', 1 ),
						paragraph( 'q', 1 ),
					];
					values[ 'copy-a' ] = reverted;
					values[ 'copy-b' ] = reverted;
					selectionRef.current = {
						selectionStart: caret( 'p', 1 ),
						selectionEnd: caret( 'p', 1 ),
					};
					vi.mocked( blockEditorActions.resetSelection ).mockClear();
					sync( syncOrder );

					expect(
						select().getBlocks( 'copy-a' )[ 0 ].attributes.foo
					).toBe( 1 );
					expect(
						select().getBlocks( 'copy-b' )[ 0 ].attributes.foo
					).toBe( 1 );
					expect(
						blockEditorActions.resetSelection
					).toHaveBeenCalledTimes( 1 );
					expect( select().getSelectionStart() ).toEqual(
						caret( cloneOf( 'copy-b', 0 ), 1 )
					);
				}
			);
		} );

		describe( 'the registry of controllers', () => {
			it( 'holds the mapping of each mounted copy and drops an unmounted one', () => {
				const { sync, controllerMap, cloneOf } = renderCopies(
					[ 'copy-a', 'copy-b' ],
					[ paragraph( 'p', 1 ) ]
				);
				sync( [ 'copy-a', 'copy-b' ] );
				expect( [ ...controllerMap.keys() ].sort() ).toEqual( [
					'copy-a',
					'copy-b',
				] );
				expect(
					controllerMap.get( 'copy-b' )?.externalToInternal.get( 'p' )
				).toBe( cloneOf( 'copy-b', 0 ) );

				sync( [ 'copy-a' ] );
				expect( [ ...controllerMap.keys() ] ).toEqual( [ 'copy-a' ] );
			} );

			it( 'maps the new blocks of a copy switched to another entity', () => {
				const { update, controllerMap, select } = renderCopies(
					[ 'copy-a' ],
					[]
				);
				update( [
					{ clientId: 'copy-a', value: [ paragraph( 'p', 1 ) ] },
				] );
				const mapping = controllerMap.get( 'copy-a' );
				update( [
					{ clientId: 'copy-a', value: [ paragraph( 'other', 1 ) ] },
				] );

				expect( controllerMap.get( 'copy-a' ) ).toBe( mapping );
				expect( mapping?.externalToInternal.has( 'p' ) ).toBe( false );
				expect( mapping?.externalToInternal.get( 'other' ) ).toBe(
					select().getBlocks( 'copy-a' )[ 0 ].clientId
				);
			} );

			it( 'is empty after 50 mounts and unmounts', () => {
				const { update, controllerMap } = renderCopies(
					[ 'copy-a', 'copy-b' ],
					[]
				);
				for ( let i = 0; i < 50; i++ ) {
					update( [
						{ clientId: 'copy-a', value: [ paragraph( 'p', i ) ] },
						{ clientId: 'copy-b', value: [ paragraph( 'p', i ) ] },
					] );
					expect( controllerMap.size ).toBe( 2 );
					update( [] );
				}
				expect( controllerMap.size ).toBe( 0 );
			} );
		} );
	} );
} );
