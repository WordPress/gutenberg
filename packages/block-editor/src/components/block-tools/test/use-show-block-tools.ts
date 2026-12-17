import { describe, expect, it } from 'vitest';
import { isGlobalElementAtRest } from '../use-show-block-tools';

function getSelectors( {
	name = 'core/template-part',
	editingMode = 'contentOnly',
	canMove = false,
	canRemove = false,
	isZoomOut = false,
}: {
	name?: string;
	editingMode?: string;
	canMove?: boolean;
	canRemove?: boolean;
	isZoomOut?: boolean;
} = {} ) {
	return {
		getBlockName: () => name,
		getBlockEditingMode: () => editingMode,
		canMoveBlock: () => canMove,
		canRemoveBlock: () => canRemove,
		isZoomOut: () => isZoomOut,
	};
}

describe( 'isGlobalElementAtRest', () => {
	it( 'is true for a template part seen from a page', () => {
		expect( isGlobalElementAtRest( getSelectors(), 'part' ) ).toBe( true );
	} );

	it( 'is false for a template part edited in its template', () => {
		expect(
			isGlobalElementAtRest(
				getSelectors( { editingMode: 'default' } ),
				'part'
			)
		).toBe( false );
	} );

	it( 'is false for a synced pattern, which keeps its toolbar', () => {
		expect(
			isGlobalElementAtRest(
				getSelectors( { name: 'core/block' } ),
				'pattern'
			)
		).toBe( false );
	} );

	it( 'is false while the toolbar still has moving or removing to offer', () => {
		expect(
			isGlobalElementAtRest( getSelectors( { canMove: true } ), 'part' )
		).toBe( false );
		expect(
			isGlobalElementAtRest( getSelectors( { canRemove: true } ), 'part' )
		).toBe( false );
	} );

	it( 'is false when zoomed out', () => {
		expect(
			isGlobalElementAtRest( getSelectors( { isZoomOut: true } ), 'part' )
		).toBe( false );
	} );
} );
