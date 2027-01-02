import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RegistryProvider, createRegistry } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as noticesStore } from '@wordpress/notices';
import { store as preferencesStore } from '@wordpress/preferences';
import { createBlock, registerBlockType } from '@wordpress/blocks';
import { RichTextData } from '@wordpress/rich-text';
import { Note } from '../note';
import { NoteReply } from '../note-thread';
import { registerSuggestionFormat } from '../../inline-suggestions';
import { store as editorStore } from '../../../store';

// The editor store pulls in `@wordpress/viewport`, which reads
// `window.matchMedia` while loading.
vi.hoisted( () => {
	globalThis.wpVitest.mockMatchMedia();
} );

vi.mock( import( '@wordpress/api-fetch' ), async ( importOriginal ) => {
	const original = await importOriginal();
	return {
		...original,
		default: vi.fn( async ( { path, parse }: any ) => {
			const body = path?.includes( '/users/me' )
				? { id: 1, name: 'Sam' }
				: {};
			return parse === false
				? new window.Response( JSON.stringify( body ) )
				: body;
		} ),
	} as unknown as typeof original;
} );

// Only the text field and its submit button matter here.
vi.mock( import( '../note-form' ), async ( importOriginal ) => {
	const original = await importOriginal();
	return {
		...original,
		NoteForm: ( { onSubmit, labels }: any ) => (
			<button onClick={ () => onSubmit( 'A reply' ) }>
				{ labels.submit }
			</button>
		),
	} as unknown as typeof original;
} );

const BLOCK = 'test/note-reopen-block';
const NOTE_ID = 9;
const MARKED = `Hello <mark class="wp-suggestion-add" data-suggestion-id="${ NOTE_ID }" data-suggestion-type="add" data-author="2">world</mark>`;

registerBlockType( BLOCK, {
	apiVersion: 3,
	title: 'Note reopen block',
	category: 'text',
	attributes: {
		content: { type: 'rich-text', source: 'rich-text' },
	},
	save: () => null,
} );
registerSuggestionFormat();

function setup( {
	suggestionStatus,
	anchored = false,
}: {
	suggestionStatus?: string;
	anchored?: boolean;
} ) {
	const registry = createRegistry();
	[
		coreStore,
		preferencesStore,
		noticesStore,
		blockEditorStore,
		editorStore,
	].forEach( ( store: any ) => registry.register( store ) );
	( registry.dispatch( coreStore ) as any ).receiveCurrentUser( {
		id: 1,
		name: 'Sam',
	} );
	const block = createBlock( BLOCK, {
		content: RichTextData.fromHTMLString(
			anchored ? MARKED : 'Hello world'
		),
	} );
	registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );

	const note: any = {
		id: NOTE_ID,
		parent: 0,
		author: 2,
		author_name: 'Riley',
		date: '2026-01-01T00:00:00',
		status: 'approved',
		content: { raw: '', rendered: '' },
		blockClientId: block.clientId,
		meta: suggestionStatus
			? {
					_wp_suggestion: JSON.stringify( {
						schemaVersion: 2,
						operations: [
							{
								type: 'inline-suggestion',
								attribute: 'content',
								suggestionType: 'add',
							},
						],
					} ),
					_wp_suggestion_status: suggestionStatus,
				}
			: {},
	};
	const onEditNote = vi.fn( async () => undefined );
	const onAddReply = vi.fn( async () => undefined );
	render(
		<RegistryProvider value={ registry }>
			<Note
				note={ note }
				isSelected
				isThreadResolved
				onEditNote={ onEditNote as any }
				onDeleteNote={ vi.fn() }
			/>
			<NoteReply
				note={ note }
				onEditNote={ onEditNote as any }
				onAddReply={ onAddReply }
				onCancel={ vi.fn() }
			/>
		</RegistryProvider>
	);
	return { onEditNote, onAddReply };
}

describe( 'Reopening a decided note', () => {
	beforeEach( () => {
		window.__experimentalSuggestionMode = true;
	} );

	it.each( [ 'applied', 'rejected' ] )(
		'offers no way to reopen a suggestion that is %s and gone from the post',
		( suggestionStatus ) => {
			const { onEditNote, onAddReply } = setup( { suggestionStatus } );

			expect(
				screen.queryByRole( 'button', { name: 'Actions' } )
			).not.toBeInTheDocument();
			// A reply is still possible, and leaves the decision alone.
			fireEvent.click( screen.getByRole( 'button', { name: 'Reply' } ) );
			expect( onAddReply ).toHaveBeenCalledWith( {
				content: 'A reply',
				parent: NOTE_ID,
			} );
			expect( onEditNote ).not.toHaveBeenCalled();
		}
	);

	it.each( [
		[ 'applied', { suggestionStatus: 'applied', anchored: true } ],
		[ 'rejected', { suggestionStatus: 'rejected', anchored: true } ],
		[ 'outdated', { suggestionStatus: 'outdated' } ],
		[ 'an ordinary note', {} ],
	] )(
		'keeps Reopen where it leads somewhere: %s',
		async ( _name, options ) => {
			const { onEditNote } = setup( options );

			fireEvent.click(
				screen.getByRole( 'button', { name: 'Actions' } )
			);
			expect(
				await screen.findByRole( 'menuitem', { name: 'Reopen' } )
			).toBeInTheDocument();
			fireEvent.click(
				screen.getByRole( 'button', {
					name: 'Reopen & Reply',
					hidden: true,
				} )
			);
			expect( onEditNote ).toHaveBeenCalledWith(
				expect.objectContaining( { id: NOTE_ID } ),
				{ status: 'hold', content: 'A reply' }
			);
		}
	);
} );
