import { describe, expect, it } from 'vitest';
import type { BlockSelection } from '../../../store/types';
import type { BlockSelectionState, ClientIdMapping } from '../types';
import {
	pickSelectionTarget as pickWithHolder,
	ROOT_SELECTION_TARGET,
	UNREACHABLE_SELECTION,
} from '../pick-selection-target';
import type { SelectionTargetController } from '../pick-selection-target';

/*
 * A controller whose clones are named after the external ID and the
 * controller, so that `p` cloned in `a` is `p@a`.
 */
function controller(
	clientId: string,
	externalIds: string[],
	generation = ''
): SelectionTargetController {
	const mapping: ClientIdMapping = {
		externalToInternal: new Map(),
		internalToExternal: new Map(),
	};
	for ( const externalId of externalIds ) {
		const internalId = `${ externalId }@${ clientId }${ generation }`;
		mapping.externalToInternal.set( externalId, internalId );
		mapping.internalToExternal.set( internalId, externalId );
	}
	return { clientId, mapping };
}

function caret( clientId: string, offset?: number ): BlockSelection {
	return offset === undefined
		? { clientId }
		: { clientId, attributeKey: 'content', offset };
}

function selection( start: BlockSelection, end = start ): BlockSelectionState {
	return { selectionStart: start, selectionEnd: end };
}

// The store holds the clones, named `p@a`, and no block by its external ID.
const isCloneInStore = ( clientId: string ) => clientId.includes( '@' );

/*
 * The holder as the store's block tree gives it: a clone `p@a` belongs to the
 * controller `a`, any other block in the store to the root block list.
 */
function pickSelectionTarget(
	options: Omit< Parameters< typeof pickWithHolder >[ 0 ], 'getHolder' >
) {
	return pickWithHolder( {
		...options,
		getHolder: ( clientId ) => {
			if ( clientId.includes( '@' ) ) {
				return clientId.split( '@' )[ 1 ].replace( /'/g, '' );
			}
			return options.isRootBlock( clientId )
				? ROOT_SELECTION_TARGET
				: undefined;
		},
	} );
}

describe( 'pickSelectionTarget', () => {
	it( 'returns null when there is no recorded selection', () => {
		const a = controller( 'a', [ 'p' ] );
		expect(
			pickSelectionTarget( {
				recorded: undefined,
				current: selection( caret( 'p@a' ) ),
				controllers: [ a ],
				isRootBlock: isCloneInStore,
			} )
		).toBeNull();
		expect(
			pickSelectionTarget( {
				recorded: {},
				current: selection( caret( 'p@a' ) ),
				controllers: [ a ],
				isRootBlock: isCloneInStore,
			} )
		).toBeNull();
	} );

	it( 'returns null when the current selection already is the recorded one', () => {
		expect(
			pickSelectionTarget( {
				recorded: selection( caret( 'p', 3 ) ),
				current: selection( caret( 'p@b', 3 ) ),
				controllers: [
					controller( 'a', [ 'p' ] ),
					controller( 'b', [ 'p' ] ),
				],
				isRootBlock: isCloneInStore,
			} )
		).toBeNull();
	} );

	// P9: the same item in the same copy, with the caret somewhere else.
	it.each( [
		[ 'the start offset', caret( 'p', 5 ), caret( 'p', 3 ) ],
		[
			'the attribute key',
			{ clientId: 'p', attributeKey: 'url', offset: 3 },
			caret( 'p', 3 ),
		],
		[ 'the end offset', caret( 'p', 3 ), caret( 'p', 7 ) ],
	] )(
		'returns the holder when only %s differs',
		( _, recordedEnd, currentEnd ) => {
			const copies = [ 'a', 'b', 'c' ].map( ( id ) =>
				controller( id, [ 'p' ] )
			);
			const recorded = selection( caret( 'p', 3 ), recordedEnd );
			const current = selection( caret( 'p@b', 3 ), {
				...currentEnd,
				clientId: 'p@b',
			} );
			expect(
				pickSelectionTarget( {
					recorded,
					current,
					controllers: copies,
					isRootBlock: isCloneInStore,
				} )
			).toBe( 'b' );
		}
	);

	it( 'returns the holder when the end block differs', () => {
		expect(
			pickSelectionTarget( {
				recorded: selection( caret( 'p' ), caret( 'q' ) ),
				current: selection( caret( 'p@b' ), caret( 'p@b' ) ),
				controllers: [
					controller( 'a', [ 'p', 'q' ] ),
					controller( 'b', [ 'p', 'q' ] ),
				],
				isRootBlock: isCloneInStore,
			} )
		).toBe( 'b' );
	} );

	it( 'returns the holder when it can show the recorded block', () => {
		expect(
			pickSelectionTarget( {
				recorded: selection( caret( 'q', 0 ) ),
				current: selection( caret( 'p@b', 4 ) ),
				controllers: [
					controller( 'a', [ 'p', 'q' ] ),
					controller( 'b', [ 'p', 'q' ] ),
				],
				isRootBlock: isCloneInStore,
			} )
		).toBe( 'b' );
	} );

	it( 'returns the first able controller in canvas order when the holder cannot show the recorded block', () => {
		expect(
			pickSelectionTarget( {
				recorded: selection( caret( 'q', 0 ) ),
				current: selection( caret( 'title@part', 0 ) ),
				controllers: [
					controller( 'part', [ 'title' ] ),
					controller( 'content-1', [ 'q' ] ),
					controller( 'content-2', [ 'q' ] ),
				],
				isRootBlock: isCloneInStore,
			} )
		).toBe( 'content-1' );
	} );

	it( 'returns the first able controller when nothing is selected', () => {
		expect(
			pickSelectionTarget( {
				recorded: selection( caret( 'p', 0 ) ),
				current: {},
				controllers: [
					controller( 'a', [ 'p' ] ),
					controller( 'b', [ 'p' ] ),
				],
				isRootBlock: isCloneInStore,
			} )
		).toBe( 'a' );
	} );

	it( 'reports when no controller can show the recorded block', () => {
		expect(
			pickSelectionTarget( {
				recorded: selection( caret( 'gone', 0 ) ),
				current: selection( caret( 'p@a', 0 ) ),
				controllers: [ controller( 'a', [ 'p' ] ) ],
				isRootBlock: isCloneInStore,
			} )
		).toBe( UNREACHABLE_SELECTION );
	} );

	describe( 'the copy that made the selection', () => {
		const copies = () => [
			controller( 'a', [ 'p', 'q' ] ),
			controller( 'b', [ 'p', 'q' ] ),
		];

		it( 'takes the selection from the holder of another copy', () => {
			expect(
				pickSelectionTarget( {
					recorded: selection( caret( 'q', 2 ) ),
					recordedBy: 'a',
					current: selection( caret( 'q@b', 2 ) ),
					controllers: copies(),
					isRootBlock: isCloneInStore,
				} )
			).toBe( 'a' );
		} );

		it( 'takes the selection from a controller of another entity', () => {
			expect(
				pickSelectionTarget( {
					recorded: selection( caret( 'q', 2 ) ),
					recordedBy: 'part-a',
					current: selection( caret( 'r@part-b', 0 ) ),
					controllers: [
						controller( 'part-a', [ 'q' ] ),
						controller( 'part-b', [ 'r' ] ),
					],
					isRootBlock: isCloneInStore,
				} )
			).toBe( 'part-a' );
		} );

		it( 'returns null when it already shows the selection', () => {
			expect(
				pickSelectionTarget( {
					recorded: selection( caret( 'q', 2 ) ),
					recordedBy: 'a',
					current: selection( caret( 'q@a', 2 ) ),
					controllers: copies(),
					isRootBlock: isCloneInStore,
				} )
			).toBeNull();
		} );

		it( 'moves the caret within itself', () => {
			expect(
				pickSelectionTarget( {
					recorded: selection( caret( 'q', 2 ) ),
					recordedBy: 'a',
					current: selection( caret( 'q@a', 7 ) ),
					controllers: copies(),
					isRootBlock: isCloneInStore,
				} )
			).toBe( 'a' );
		} );

		it( 'leaves the choice to the canvas when it cannot show the selection', () => {
			expect(
				pickSelectionTarget( {
					recorded: selection( caret( 'q', 2 ) ),
					recordedBy: 'gone',
					current: selection( caret( 'p@b', 0 ) ),
					controllers: copies(),
					isRootBlock: isCloneInStore,
				} )
			).toBe( 'b' );
		} );
	} );

	describe( 'the root block list', () => {
		const isRootBlock = ( clientId: string ) =>
			[ 'heading', 'p@a' ].includes( clientId );

		it( 'holds a selected block that no controller maps', () => {
			expect(
				pickSelectionTarget( {
					recorded: selection( caret( 'heading', 2 ) ),
					current: selection( caret( 'heading', 0 ) ),
					controllers: [ controller( 'a', [ 'p' ] ) ],
					isRootBlock,
				} )
			).toBe( ROOT_SELECTION_TARGET );
		} );

		it( 'returns null when the root already holds the recorded selection', () => {
			expect(
				pickSelectionTarget( {
					recorded: selection( caret( 'heading', 2 ) ),
					current: selection( caret( 'heading', 2 ) ),
					controllers: [ controller( 'a', [ 'p' ] ) ],
					isRootBlock,
				} )
			).toBeNull();
		} );

		it( 'gives a root block to the root when the caret is in a controller', () => {
			expect(
				pickSelectionTarget( {
					recorded: selection( caret( 'heading', 2 ) ),
					current: selection( caret( 'p@a', 0 ) ),
					controllers: [ controller( 'a', [ 'p' ] ) ],
					isRootBlock,
				} )
			).toBe( ROOT_SELECTION_TARGET );
		} );

		it( 'gives a controller block to the controller when the caret is in the root', () => {
			expect(
				pickSelectionTarget( {
					recorded: selection( caret( 'p', 1 ) ),
					current: selection( caret( 'heading', 0 ) ),
					controllers: [ controller( 'a', [ 'p' ] ) ],
					isRootBlock,
				} )
			).toBe( 'a' );
		} );
	} );

	/*
	 * P10. Each copy syncs in turn and asks the function. The one it names
	 * applies the recorded selection to its own clone of the block, which is
	 * what `resetSelection` does in the hook. Whatever the order, the copies
	 * must agree, and at most one of them may act.
	 */
	describe( 'every copy gets the same answer', () => {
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

		type Scenario = {
			name: string;
			copies: string[];
			// The copy holding the caret, or none.
			holder: string | null;
			currentOffset: number;
			// The recorded selection, in the external `p` or `q`.
			recordedBlock: string;
			recordedOffset: number;
			expectedTarget: string | null;
		};

		const scenarios: Scenario[] = [ 2, 3 ].flatMap( ( count ) => {
			const copies = [ 'a', 'b', 'c' ].slice( 0, count );
			const last = copies[ count - 1 ];
			return [
				{
					name: `${ count } copies, caret already in place`,
					copies,
					holder: last,
					currentOffset: 3,
					recordedBlock: 'p',
					recordedOffset: 3,
					expectedTarget: null,
				},
				{
					name: `${ count } copies, same block, other offset`,
					copies,
					holder: last,
					currentOffset: 1,
					recordedBlock: 'p',
					recordedOffset: 3,
					expectedTarget: last,
				},
				{
					name: `${ count } copies, other block`,
					copies,
					holder: last,
					currentOffset: 1,
					recordedBlock: 'q',
					recordedOffset: 0,
					expectedTarget: last,
				},
				{
					name: `${ count } copies, nothing selected`,
					copies,
					holder: null,
					currentOffset: 0,
					recordedBlock: 'q',
					recordedOffset: 0,
					expectedTarget: 'a',
				},
			];
		} );

		it.each( scenarios )( '$name', ( scenario ) => {
			const recorded = selection(
				caret( scenario.recordedBlock, scenario.recordedOffset )
			);
			for ( const order of permutations( scenario.copies ) ) {
				// Canvas order is fixed; the sync order is what varies.
				const controllers = scenario.copies.map( ( id ) =>
					controller( id, [ 'p', 'q' ] )
				);
				let current: BlockSelectionState = scenario.holder
					? selection(
							caret(
								`p@${ scenario.holder }`,
								scenario.currentOffset
							)
						)
					: {};
				const answers: Array< string | symbol | null > = [];
				const resets: string[] = [];
				for ( const id of order ) {
					const target = pickSelectionTarget( {
						recorded,
						current,
						controllers,
						isRootBlock: isCloneInStore,
					} );
					answers.push( target );
					if ( target === id ) {
						resets.push( id );
						current = selection(
							caret(
								`${ scenario.recordedBlock }@${ id }`,
								scenario.recordedOffset
							)
						);
					}
				}
				expect( resets.length ).toBeLessThanOrEqual( 1 );
				expect( resets[ 0 ] ?? null ).toBe( scenario.expectedTarget );
				// Copies asked before the reset agree on the target; those
				// asked after it find nothing left to do.
				const resetIndex = resets.length
					? order.indexOf( resets[ 0 ] )
					: -1;
				answers.forEach( ( answer, index ) =>
					expect( answer ).toBe(
						resetIndex === -1 || index <= resetIndex
							? scenario.expectedTarget
							: null
					)
				);
			}
		} );
	} );
} );
