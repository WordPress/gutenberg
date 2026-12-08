import { describe, expect, it, vi } from 'vitest';
import {
	countBlocks,
	getAppendableClientIds,
	getCommonDepthClientIds,
	getDragDisplacementValues,
} from '../utils';
import type { ClientIdsTreeNode } from '../../../store/types';

describe( 'getCommonDepthClientIds', () => {
	it( 'should return start and end when no depth is provided', () => {
		const result = getCommonDepthClientIds(
			'start-id',
			'clicked-id',
			[],
			[]
		);

		expect( result ).toEqual( { start: 'start-id', end: 'clicked-id' } );
	} );

	it( 'should return deepest start and end when depths match', () => {
		const result = getCommonDepthClientIds(
			'start-id',
			'clicked-id',
			[ 'start-1', 'start-2', 'start-3' ],
			[ 'end-1', 'end-2', 'end-3' ]
		);

		expect( result ).toEqual( { start: 'start-id', end: 'clicked-id' } );
	} );

	it( 'should return shallower ids when start is shallower', () => {
		const result = getCommonDepthClientIds(
			'start-id',
			'clicked-id',
			[ 'start-1' ],
			[ 'end-1', 'end-2', 'end-3' ]
		);

		expect( result ).toEqual( { start: 'start-id', end: 'end-2' } );
	} );

	it( 'should return shallower ids when end is shallower', () => {
		const result = getCommonDepthClientIds(
			'start-id',
			'clicked-id',
			[ 'start-1', 'start-2', 'start-3' ],
			[ 'end-1', 'end-2' ]
		);

		expect( result ).toEqual( { start: 'start-3', end: 'clicked-id' } );
	} );
} );

describe( 'getDragDisplacementValues', () => {
	const blockIndexes = {
		'block-a': 0,
		'block-b': 1,
		'block-c': 2,
		'block-d': 3,
		'block-e': 4,
		'block-f': 5,
		'block-g': 6,
		'block-h': 7,
	};

	it( 'should return displacement of normal when block is after dragged block and drop target', () => {
		const result = getDragDisplacementValues( {
			blockIndexes,
			blockDropTargetIndex: 3,
			blockDropPosition: 'bottom',
			clientId: 'block-h',
			firstDraggedBlockIndex: 5,
			isDragged: false,
		} );

		expect( result ).toEqual( {
			displacement: 'normal',
			isAfterDraggedBlocks: true,
			isNesting: false,
		} );
	} );

	it( 'should return displacement of up when block is after dragged block and before the drop target', () => {
		const result = getDragDisplacementValues( {
			blockIndexes,
			blockDropTargetIndex: 7,
			blockDropPosition: 'bottom',
			clientId: 'block-d',
			firstDraggedBlockIndex: 2,
			isDragged: false,
		} );

		expect( result ).toEqual( {
			displacement: 'up',
			isAfterDraggedBlocks: true,
			isNesting: false,
		} );
	} );

	it( 'should return displacement of down when block is before dragged block and after the drop target', () => {
		const result = getDragDisplacementValues( {
			blockIndexes,
			blockDropTargetIndex: 1,
			blockDropPosition: 'bottom',
			clientId: 'block-d',
			firstDraggedBlockIndex: 6,
			isDragged: false,
		} );

		expect( result ).toEqual( {
			displacement: 'down',
			isAfterDraggedBlocks: false,
			isNesting: false,
		} );
	} );

	it( 'should return isNesting of true when block is just before the drop target and drop position is inside', () => {
		const result = getDragDisplacementValues( {
			blockIndexes,
			blockDropTargetIndex: 1,
			blockDropPosition: 'inside',
			clientId: 'block-a',
			firstDraggedBlockIndex: 6,
			isDragged: false,
		} );

		expect( result ).toEqual( {
			displacement: 'normal',
			isAfterDraggedBlocks: false,
			isNesting: true,
		} );
	} );

	it( 'should return isNesting of false when block is not just before the drop target and drop position is inside', () => {
		const result = getDragDisplacementValues( {
			blockIndexes,
			blockDropTargetIndex: 1,
			blockDropPosition: 'inside',
			clientId: 'block-b',
			firstDraggedBlockIndex: 6,
			isDragged: false,
		} );

		expect( result ).toEqual( {
			displacement: 'down',
			isAfterDraggedBlocks: false,
			isNesting: false,
		} );
	} );

	it( 'should return displacement of up when drop target index is null and block is after dragged block', () => {
		const result = getDragDisplacementValues( {
			blockIndexes,
			blockDropTargetIndex: null,
			blockDropPosition: 'bottom',
			clientId: 'block-h',
			firstDraggedBlockIndex: 5,
			isDragged: false,
		} );

		expect( result ).toEqual( {
			displacement: 'up',
			isAfterDraggedBlocks: true,
			isNesting: false,
		} );
	} );

	it( 'should return displacement of normal when drop target index is null and block is before dragged block', () => {
		const result = getDragDisplacementValues( {
			blockIndexes,
			blockDropTargetIndex: null,
			blockDropPosition: 'bottom',
			clientId: 'block-c',
			firstDraggedBlockIndex: 5,
			isDragged: false,
		} );

		expect( result ).toEqual( {
			displacement: 'normal',
			isAfterDraggedBlocks: false,
			isNesting: false,
		} );
	} );

	it( 'should return displacement of normal when dragging a file (no dragged block) and the block is before the target index', () => {
		const result = getDragDisplacementValues( {
			blockIndexes,
			blockDropTargetIndex: 3,
			blockDropPosition: 'bottom',
			clientId: 'block-b',
			firstDraggedBlockIndex: undefined,
			isDragged: false,
		} );

		expect( result ).toEqual( {
			displacement: 'normal',
			isAfterDraggedBlocks: false,
			isNesting: false,
		} );
	} );

	it( 'should return displacement of down when dragging a file (no dragged block) and the block is after the target index', () => {
		const result = getDragDisplacementValues( {
			blockIndexes,
			blockDropTargetIndex: 3,
			blockDropPosition: 'bottom',
			clientId: 'block-h',
			firstDraggedBlockIndex: undefined,
			isDragged: false,
		} );

		expect( result ).toEqual( {
			displacement: 'down',
			isAfterDraggedBlocks: false,
			isNesting: false,
		} );
	} );

	it( 'should return displacement of normal when dragging a file (no dragged block) and dragging outside the list view (drop target of null)', () => {
		const result = getDragDisplacementValues( {
			blockIndexes,
			blockDropTargetIndex: null,
			blockDropPosition: 'bottom',
			clientId: 'block-h',
			firstDraggedBlockIndex: undefined,
			isDragged: false,
		} );

		expect( result ).toEqual( {
			displacement: 'normal',
			isAfterDraggedBlocks: false,
			isNesting: false,
		} );
	} );

	it( 'should return undefined displacement if the target index is undefined', () => {
		const result = getDragDisplacementValues( {
			blockIndexes,
			blockDropTargetIndex: undefined,
			blockDropPosition: 'bottom',
			clientId: 'block-h',
			firstDraggedBlockIndex: undefined,
			isDragged: false,
		} );

		expect( result ).toEqual( {
			displacement: undefined,
			isAfterDraggedBlocks: false,
			isNesting: false,
		} );
	} );

	it( 'should return all undefined values if the block is dragged', () => {
		const result = getDragDisplacementValues( {
			blockIndexes,
			blockDropTargetIndex: 3,
			blockDropPosition: 'bottom',
			clientId: 'block-h',
			firstDraggedBlockIndex: 7,
			isDragged: true,
		} );

		expect( result ).toEqual( {
			displacement: undefined,
			isAfterDraggedBlocks: undefined,
			isNesting: undefined,
		} );
	} );
} );

describe( 'countBlocks', () => {
	const block = (
		clientId: string,
		innerBlocks: ClientIdsTreeNode[] = []
	): ClientIdsTreeNode => ( { clientId, innerBlocks } );

	// menu
	// ├─ a
	// │  ├─ a1
	// │  └─ a2
	// │     └─ a2x
	// └─ b (empty)
	const tree = block( 'menu', [
		block( 'a', [ block( 'a1' ), block( 'a2', [ block( 'a2x' ) ] ) ] ),
		block( 'b' ),
	] );
	const appendable =
		( ...clientIds: string[] ) =>
		( clientId: string ) =>
			clientIds.includes( clientId );

	it( 'counts a collapsed block as one row', () => {
		expect( countBlocks( tree, {}, undefined, 0 ) ).toBe( 1 );
	} );

	it( 'counts every row when every level is expanded', () => {
		expect( countBlocks( tree, {}, undefined, Infinity ) ).toBe( 6 );
	} );

	it( 'expands only as many levels as given by default', () => {
		// menu, a, b; a's items stay collapsed.
		expect( countBlocks( tree, {}, undefined, 1 ) ).toBe( 3 );
		// menu, a, a1, a2, b; a2's item stays collapsed.
		expect( countBlocks( tree, {}, undefined, 2 ) ).toBe( 5 );
	} );

	it( 'follows blocks expanded or collapsed by hand over the default', () => {
		expect( countBlocks( tree, { a2: true }, undefined, 2 ) ).toBe( 6 );
		expect( countBlocks( tree, { a: false }, undefined, 2 ) ).toBe( 3 );
	} );

	it( 'leaves out dragged blocks and their items', () => {
		expect( countBlocks( tree, {}, [ 'a' ], Infinity ) ).toBe( 2 );
		expect( countBlocks( tree, {}, [ 'menu' ], Infinity ) ).toBe( 0 );
	} );

	it( 'adds an appender row to each expanded block that gets one', () => {
		// menu, a, a1, a2, a2x, b, plus the appenders of menu, a and a2,
		// and of the empty b.
		expect(
			countBlocks(
				tree,
				{},
				undefined,
				Infinity,
				appendable( 'menu', 'a', 'a2', 'b' )
			)
		).toBe( 10 );
	} );

	it( 'adds no appender row to a collapsed block', () => {
		// menu, a, b, plus the appenders of menu and of the empty b.
		expect(
			countBlocks(
				tree,
				{},
				undefined,
				1,
				appendable( 'menu', 'a', 'a2', 'b' )
			)
		).toBe( 5 );
	} );

	it( 'expands an empty block with an appender unless collapsed by hand', () => {
		const empty = block( 'empty' );
		expect(
			countBlocks( empty, {}, undefined, 0, appendable( 'empty' ) )
		).toBe( 2 );
		expect(
			countBlocks(
				empty,
				{ empty: false },
				undefined,
				Infinity,
				appendable( 'empty' )
			)
		).toBe( 1 );
		expect( countBlocks( empty, {}, undefined, Infinity ) ).toBe( 1 );
	} );

	it( 'offers no appender inside a block that has none', () => {
		// menu, a, a1, a2, a2x, b, plus the appender of menu only: a takes
		// none, so neither does a2 inside it.
		expect(
			countBlocks(
				tree,
				{},
				undefined,
				Infinity,
				appendable( 'menu', 'a2' )
			)
		).toBe( 7 );
	} );
} );

describe( 'getAppendableClientIds', () => {
	const block = (
		clientId: string,
		innerBlocks: ClientIdsTreeNode[] = []
	): ClientIdsTreeNode => ( { clientId, innerBlocks } );

	// a
	// ├─ a1
	// │  └─ a1x
	// └─ a2
	// b
	// └─ b1
	const tree = [
		block( 'a', [ block( 'a1', [ block( 'a1x' ) ] ), block( 'a2' ) ] ),
		block( 'b', [ block( 'b1' ) ] ),
	];

	it( 'lists every block that gets an appender row', () => {
		expect( getAppendableClientIds( tree, () => true ) ).toEqual( {
			a: true,
			a1: true,
			a1x: true,
			a2: true,
			b: true,
			b1: true,
		} );
	} );

	it( 'leaves out the blocks inside a block that gets none, without checking them', () => {
		const canAppend = vi.fn( ( clientId: string ) => clientId !== 'b' );
		expect( getAppendableClientIds( tree, canAppend ) ).toEqual( {
			a: true,
			a1: true,
			a1x: true,
			a2: true,
		} );
		expect( canAppend ).not.toHaveBeenCalledWith( 'b1' );
	} );

	it( 'skips missing blocks', () => {
		expect(
			getAppendableClientIds(
				[ undefined as unknown as ClientIdsTreeNode, block( 'a' ) ],
				() => true
			)
		).toEqual( { a: true } );
	} );
} );
