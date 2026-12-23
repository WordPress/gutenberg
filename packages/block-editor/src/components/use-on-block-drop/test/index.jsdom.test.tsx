import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import {
	createBlock,
	getDefaultBlockName,
	registerBlockType,
	setDefaultBlockName,
	store as blocksStore,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { unlock } from '../../../lock-unlock';
import { store as blockEditorStore } from '../../../store';
import useOnBlockDrop from '../';

describe( 'useOnBlockDrop', () => {
	const originalDefaultBlockName = getDefaultBlockName();

	beforeAll( () => {
		const settings = {
			apiVersion: 3,
			category: 'text',
			attributes: { content: { type: 'string', default: '' } },
			save: () => null,
		};
		registerBlockType( 'test/text', { ...settings, title: 'Text' } );
		registerBlockType( 'test/group', { ...settings, title: 'Group' } );
		registerBlockType( 'test/child', {
			...settings,
			title: 'Child',
			ancestor: [ 'test/group' ],
		} );
		setDefaultBlockName( 'test/text' );
	} );

	afterAll( () => {
		unregisterBlockType( 'test/text' );
		unregisterBlockType( 'test/group' );
		unregisterBlockType( 'test/child' );
		// There may have been no default block before.
		setDefaultBlockName( originalDefaultBlockName! );
	} );

	function createText( content = '' ) {
		return createBlock( 'test/text', { content } );
	}

	// Renders the hook in an editor with the given blocks, and returns a
	// function that drops blocks in place of a top-level block.
	function setup( blocks: Block[] ) {
		const registry = createRegistry();
		registry.register( blocksStore );
		registry.register( blockEditorStore );
		const actions = registry.dispatch( blockEditorStore );
		const selectors = registry.select( blockEditorStore );
		actions.resetBlocks( blocks );
		for ( const { name, clientId } of blocks ) {
			if ( name === 'test/group' ) {
				actions.updateBlockListSettings( clientId, {} );
			}
		}

		function dropInPlaceOf(
			target: Block,
			dragged: Block[],
			{ type = 'block', duringDrag = () => {} } = {}
		) {
			const srcClientIds = dragged.map( ( { clientId } ) => clientId );
			const data = JSON.stringify( {
				type,
				blocks: dragged,
				srcClientIds,
				srcRootClientId: selectors.getBlockRootClientId(
					srcClientIds[ 0 ]
				),
			} );
			// The drag data is set when the drag starts.
			duringDrag();
			const event = new Event( 'drop' ) as DragEvent;
			Object.defineProperty( event, 'dataTransfer', {
				value: {
					files: [],
					items: [],
					getData: ( format: string ) =>
						format === 'wp-blocks' ? data : '',
				},
			} );
			let onDrop: ReturnType< typeof useOnBlockDrop >;
			function DropZone() {
				onDrop = useOnBlockDrop(
					'',
					selectors.getBlockIndex( target.clientId ),
					{ operation: 'replace' }
				);
				return null;
			}
			render(
				<RegistryProvider value={ registry }>
					<DropZone />
				</RegistryProvider>
			);
			onDrop!( event );
		}

		return { actions, selectors, dropInPlaceOf };
	}

	it( 'keeps blocks selected when they replace an empty block', () => {
		const first = createText( 'First' );
		const second = createText( 'Second' );
		const empty = createText();
		const { actions, selectors, dropInPlaceOf } = setup( [
			first,
			second,
			empty,
		] );
		const draggedIds = [ first.clientId, second.clientId ];
		actions.multiSelect( first.clientId, second.clientId );

		dropInPlaceOf( empty, [ first, second ] );

		expect( selectors.getBlockOrder() ).toEqual( draggedIds );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( draggedIds );
	} );

	it( 'selects the dropped block when the selection held the empty block', () => {
		const text = createText( 'Selected' );
		const empty = createText();
		const dragged = createText( 'Dragged' );
		const { actions, selectors, dropInPlaceOf } = setup( [
			text,
			empty,
			dragged,
		] );
		actions.multiSelect( text.clientId, empty.clientId );

		dropInPlaceOf( empty, [ dragged ] );

		expect( selectors.getBlockOrder() ).toEqual( [
			text.clientId,
			dragged.clientId,
		] );
		expect( selectors.getSelectedBlockClientIds() ).toEqual( [
			dragged.clientId,
		] );
	} );

	it( 'does not move the dragged blocks when the empty block is one of them', () => {
		const text = createText( 'Dragged' );
		const empty = createText();
		const blocks = [ text, empty, createText( 'A' ), createText( 'B' ) ];
		const { selectors, dropInPlaceOf } = setup( blocks );

		dropInPlaceOf( empty, [ text, empty ] );

		expect( selectors.getBlockOrder() ).toEqual(
			blocks.map( ( { clientId } ) => clientId )
		);
	} );

	it( 'does not lose a block that is not allowed in place of the empty block', () => {
		const child = createBlock( 'test/child' );
		const group = createBlock( 'test/group', {}, [ child ] );
		const empty = createText();
		const { selectors, dropInPlaceOf } = setup( [ group, empty ] );

		dropInPlaceOf( empty, [ child ] );

		expect( selectors.getBlockOrder() ).toEqual( [
			group.clientId,
			empty.clientId,
		] );
		expect( selectors.getBlockOrder( group.clientId ) ).toEqual( [
			child.clientId,
		] );
	} );

	it( 'does not duplicate a block that asks for confirmation before its removal', () => {
		const group = createBlock( 'test/group' );
		const empty = createText();
		const { actions, selectors, dropInPlaceOf } = setup( [ group, empty ] );
		unlock( actions ).setBlockRemovalRules( [
			{
				postTypes: [],
				callback: ( [ { name } ]: Block[] ) =>
					name === 'test/group' ? 'Are you sure?' : undefined,
			},
		] );

		dropInPlaceOf( empty, [ group ] );

		expect( selectors.getBlockOrder() ).toEqual( [ group.clientId ] );
		expect( unlock( selectors ).getRemovalPromptData() ).toBeFalsy();
	} );

	describe( 'when another user edits during the drag', () => {
		it.each( [ 'block', 'inserter' ] )(
			'keeps content added to the empty block (%s)',
			( type ) => {
				const dragged = createText( 'Dragged' );
				const target = createText();
				const { actions, selectors, dropInPlaceOf } = setup(
					type === 'block' ? [ dragged, target ] : [ target ]
				);

				dropInPlaceOf( target, [ dragged ], {
					type,
					duringDrag: () =>
						actions.updateBlockAttributes( target.clientId, {
							content: 'Typed',
						} ),
				} );

				expect(
					selectors
						.getBlocks()
						.map( ( { attributes } ) => attributes.content )
				).toEqual( [ 'Dragged', 'Typed' ] );
			}
		);

		it( 'does not duplicate a block that moved to another parent', () => {
			const text = createText( 'Dragged' );
			const from = createBlock( 'test/group', {}, [ text ] );
			const to = createBlock( 'test/group' );
			const empty = createText();
			const { actions, selectors, dropInPlaceOf } = setup( [
				from,
				to,
				empty,
			] );

			dropInPlaceOf( empty, [ text ], {
				duringDrag: () =>
					actions.moveBlockToPosition(
						text.clientId,
						from.clientId,
						to.clientId,
						0
					),
			} );

			expect( selectors.getBlockOrder( to.clientId ) ).toEqual( [
				text.clientId,
			] );
			expect( selectors.getBlockOrder() ).toEqual( [
				from.clientId,
				to.clientId,
				empty.clientId,
			] );
		} );

		it( 'does not move a block added between the dragged blocks', () => {
			const first = createText( 'First' );
			const second = createText( 'Second' );
			const added = createText( 'Added' );
			const other = createText( 'Other' );
			const empty = createText();
			const { actions, selectors, dropInPlaceOf } = setup( [
				first,
				second,
				other,
				empty,
			] );

			dropInPlaceOf( empty, [ first, second ], {
				duringDrag: () => actions.insertBlock( added, 1 ),
			} );

			expect( selectors.getBlockOrder() ).toEqual( [
				first.clientId,
				added.clientId,
				second.clientId,
				other.clientId,
				empty.clientId,
			] );
		} );
	} );
} );
