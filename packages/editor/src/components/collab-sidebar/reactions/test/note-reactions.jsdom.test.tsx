import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { dispatch } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import { NoteReactions } from '../note-reactions';
import type { ReactionSummary } from '../use-note-reactions';

const NOTE_ID = 1;

let summary: ReactionSummary = {};

vi.mock( import( '../emoji-picker' ), () => ( { default: () => <></> } ) );
vi.mock( import( '../use-note-reactions' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useNoteReactions: () => [ summary, async () => {} ],
} ) );

function updateSettings( settings: Record< string, unknown > ) {
	dispatch( blockEditorStore ).updateSettings( settings );
}

describe( 'NoteReactions', () => {
	beforeEach( () => {
		updateSettings( {
			noteReactionEmojiRules: undefined,
			noteEmojiLabelOverrides: undefined,
		} );
	} );

	it( 'only lets users remove a reaction the site no longer allows', () => {
		updateSettings( {
			noteReactionEmojiRules: {
				allowUnlisted: true,
				exclude: [ '1f44e', '1f525' ],
			},
		} );
		summary = {
			'1f44e': { count: 2, current_user_reaction: 0 },
			'1f525': { count: 2, current_user_reaction: 7 },
			'1f44d': { count: 2, current_user_reaction: 0 },
		};

		render(
			<NoteReactions noteId={ NOTE_ID } canReact disabled={ false } />
		);

		const isDisabled = ( name: RegExp ) =>
			screen
				.getByRole( 'button', { name } )
				.getAttribute( 'aria-disabled' ) === 'true';
		expect( isDisabled( /👎/ ) ).toBe( true );
		expect( isDisabled( /🔥/ ) ).toBe( false );
		expect( isDisabled( /Thumbs up/ ) ).toBe( false );
	} );

	it( 'keeps the name a site gives a default emoji when listing who reacted', () => {
		updateSettings( { noteEmojiLabelOverrides: { 2764: 'Love' } } );
		summary = { 2764: { count: 1, current_user_reaction: 0 } };
		const query = {
			post: null,
			parent: NOTE_ID,
			type: 'reaction',
			status: 'approve',
			per_page: -1,
			_fields: 'id,author_name,content',
		};
		const { receiveEntityRecords, finishResolution } = dispatch(
			coreStore
		) as any;
		receiveEntityRecords(
			'root',
			'comment',
			[ { id: 5, author_name: 'Ada', content: { raw: '2764' } } ],
			query
		);
		finishResolution( 'getEntityRecords', [ 'root', 'comment', query ] );

		render(
			<NoteReactions noteId={ NOTE_ID } canReact disabled={ false } />
		);
		const pill = screen.getByRole( 'button', { name: 'Love, 1 reaction' } );
		fireEvent.mouseEnter( pill );

		expect( pill ).toHaveAccessibleName( 'Ada reacted with Love' );
	} );
} );
