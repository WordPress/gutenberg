import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { pasteHandler } from '@wordpress/blocks';
import { useDispatch, useSelect } from '@wordpress/data';
import useClipboardHandler from '../use-clipboard-handler';

vi.mock( import( '@wordpress/blocks' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	pasteHandler: vi.fn(),
	hasBlockSupport: vi.fn( () => true ),
} ) );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
	useDispatch: vi.fn(),
	useRegistry: vi.fn( () => ( {} ) as never ),
} ) );

vi.mock( import( '@wordpress/dom' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	documentHasSelection: vi.fn( () => false ),
	isEntirelySelected: vi.fn( () => false ),
} ) );

vi.mock( import( '../../../utils/use-notify-copy' ), () => ( {
	useNotifyCopy: () => vi.fn(),
} ) );

const CLIENT_ID = 'heading-client-id';
const ROOT_CLIENT_ID = 'column-client-id';

function setup( {
	isFullySelected = false,
	canRemoveBlocks = true,
	canInsertBlockType = true,
}: {
	isFullySelected?: boolean;
	canRemoveBlocks?: boolean;
	canInsertBlockType?: boolean;
} ) {
	const selectors = {
		getBlocksByClientId: vi.fn(),
		getSelectedBlockClientIds: vi.fn( () => [ CLIENT_ID ] ),
		hasMultiSelection: vi.fn( () => false ),
		getSettings: vi.fn( () => ( {} ) ),
		getBlockName: vi.fn( () => 'core/heading' ),
		__unstableIsFullySelected: vi.fn( () => isFullySelected ),
		__unstableIsSelectionCollapsed: vi.fn( () => true ),
		__unstableIsSelectionMergeable: vi.fn( () => true ),
		__unstableGetSelectedBlocksWithPartialSelection: vi.fn(),
		// Like a content-only section, only the default block is allowed.
		canInsertBlockType: vi.fn(
			( name: string ) => canInsertBlockType || name !== 'core/heading'
		),
		canRemoveBlocks: vi.fn( () => canRemoveBlocks ),
		getBlockRootClientId: vi.fn( () => ROOT_CLIENT_ID ),
		getBlockAttributes: vi.fn( () => ( {} ) ),
		getSelectionStart: vi.fn( () => ( {} ) ),
	};
	const actions = {
		flashBlock: vi.fn(),
		removeBlocks: vi.fn(),
		replaceBlocks: vi.fn(),
		__unstableDeleteSelection: vi.fn(),
		__unstableExpandSelection: vi.fn(),
		__unstableSplitSelection: vi.fn(),
		selectionChange: vi.fn(),
	};
	vi.mocked( useSelect ).mockReturnValue( selectors as never );
	vi.mocked( useDispatch ).mockReturnValue( actions as never );

	function Component() {
		const ref = useClipboardHandler();
		return (
			<div ref={ ref }>
				<div
					role="textbox"
					contentEditable
					suppressContentEditableWarning
				>
					Text
				</div>
			</div>
		);
	}

	render( <Component /> );
	const editable = screen.getByRole( 'textbox' );
	editable.focus();

	function paste() {
		const event = new Event( 'paste', {
			bubbles: true,
			cancelable: true,
		} ) as ClipboardEvent;
		Object.defineProperty( event, 'clipboardData', {
			value: {
				types: [ 'text/plain' ],
				items: [],
				files: [],
				getData: ( type: string ) =>
					type === 'text/plain' ? 'one\ntwo' : '',
			},
		} );
		editable.dispatchEvent( event );
		return event;
	}

	return { actions, paste };
}

describe( 'useClipboardHandler', () => {
	beforeEach( () => {
		// Several paragraphs or a block, which are not an inline paste.
		vi.mocked( pasteHandler ).mockReturnValue( [
			{ name: 'core/paragraph', clientId: 'a' },
			{ name: 'core/paragraph', clientId: 'b' },
		] as never );
	} );

	afterEach( () => {
		vi.clearAllMocks();
	} );

	describe( 'a fully selected block', () => {
		it( 'replaces the blocks with the pasted blocks', () => {
			const { actions, paste } = setup( { isFullySelected: true } );

			const event = paste();

			expect( event.defaultPrevented ).toBe( true );
			expect( actions.replaceBlocks ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'leaves the paste to rich text if the blocks cannot be removed', () => {
			const { actions, paste } = setup( {
				isFullySelected: true,
				canRemoveBlocks: false,
			} );

			const event = paste();

			expect( event.defaultPrevented ).toBe( false );
			expect( actions.replaceBlocks ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'a selection within a block', () => {
		it( 'splits the block around the pasted blocks', () => {
			const { actions, paste } = setup( {} );

			const event = paste();

			expect( event.defaultPrevented ).toBe( true );
			expect( actions.__unstableSplitSelection ).toHaveBeenCalledTimes(
				1
			);
		} );

		it( 'leaves the paste to rich text if the block type cannot be inserted in its parent', () => {
			const { actions, paste } = setup( {
				canInsertBlockType: false,
			} );

			const event = paste();

			expect( event.defaultPrevented ).toBe( false );
			expect( actions.__unstableSplitSelection ).not.toHaveBeenCalled();
			expect( actions.replaceBlocks ).not.toHaveBeenCalled();
		} );
	} );
} );
