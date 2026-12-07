import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { store as noticesStore } from '@wordpress/notices';
import { store as coreStore } from '@wordpress/core-data';
import { useDispatch, useSelect } from '@wordpress/data';
import { store as editorStore } from '../../../store';
import { useNoteActions } from '../hooks';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		useDispatch: vi.fn(),
		useSelect: vi.fn(),
		useRegistry: vi.fn( () => ( {
			batch: ( fn: () => void ) => fn(),
		} ) ),
	} as never;
} );

// The editor store pulls in viewport listeners that jsdom can't run.
vi.mock(
	import( '../../../store' ),
	() => ( { store: { name: 'core/editor' } } ) as never
);

vi.mock(
	import( '../../../lock-unlock' ),
	() =>
		( {
			unlock: () => ( {
				__unstableMarkNextChangeAsNotPersistent: vi.fn(),
				__unstableMarkLastChangeAsPersistent: vi.fn(),
			} ),
		} ) as never
);

vi.mock(
	import( '@wordpress/core-data' ),
	() =>
		( {
			store: { name: 'core' },
			useEntityRecords: vi.fn(),
		} ) as never
);

vi.mock(
	import( '@wordpress/block-editor' ),
	() =>
		( {
			store: { name: 'core/block-editor' },
			privateApis: {},
		} ) as never
);

describe( 'useNoteActions', () => {
	const createNotice = vi.fn();
	const saveEntityRecord = vi.fn();
	const deleteEntityRecord = vi.fn();
	const updateBlockAttributes = vi.fn();

	beforeEach( () => {
		vi.clearAllMocks();
		saveEntityRecord.mockResolvedValue( { id: 42 } );
		deleteEntityRecord.mockResolvedValue( undefined );

		vi.mocked( useDispatch ).mockImplementation( ( store ) => {
			if ( store === noticesStore ) {
				return { createNotice } as never;
			}
			if ( store === coreStore ) {
				return {
					saveEntityRecord,
					deleteEntityRecord,
				} as never;
			}
			return { updateBlockAttributes } as never;
		} );

		vi.mocked( useSelect ).mockImplementation( ( selector ) => {
			if ( typeof selector === 'function' ) {
				return {};
			}
			if ( selector === editorStore ) {
				return { getCurrentPostId: () => 10 } as never;
			}
			return {
				getBlockAttributes: () => ( {} ),
				getBlockCount: () => 0,
				getBlockName: () => 'core/paragraph',
				getSelectedBlockClientIds: () => [],
				getSelectionStart: () => ( {} ),
				getSelectionEnd: () => ( {} ),
				__unstableIsFullySelected: () => false,
				__unstableIsSelectionCollapsed: () => true,
			} as never;
		} );
	} );

	it( 'passes info status to createNotice for add, edit, delete, and restore snackbars', async () => {
		const { result } = renderHook( () => useNoteActions() );

		await result.current.onCreate( { content: 'New note', parent: 1 } );
		expect( createNotice ).toHaveBeenLastCalledWith(
			'info',
			'Reply added.',
			{
				type: 'snackbar',
				isDismissible: true,
			}
		);

		await result.current.onEdit(
			{ id: 42, blockClientIds: [] },
			{ content: 'Edited note' }
		);
		expect( createNotice ).toHaveBeenLastCalledWith(
			'info',
			'Note updated.',
			{
				type: 'snackbar',
				isDismissible: true,
			}
		);

		await result.current.onDelete( {
			id: 42,
			blockClientIds: [],
			_links: { 'wp:action-trash': [ { href: '/trash' } ] },
		} as never );
		expect( createNotice ).toHaveBeenLastCalledWith(
			'info',
			'Note deleted.',
			expect.objectContaining( {
				type: 'snackbar',
				isDismissible: true,
			} )
		);

		const deleteOptions = createNotice.mock.calls.at( -1 )?.[ 2 ];
		await deleteOptions.actions[ 0 ].onClick();
		expect( createNotice ).toHaveBeenLastCalledWith(
			'info',
			'Note restored.',
			{
				type: 'snackbar',
				isDismissible: true,
			}
		);
	} );
} );
