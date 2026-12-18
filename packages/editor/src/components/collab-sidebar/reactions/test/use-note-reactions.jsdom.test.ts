import { describe, expect, it } from 'vitest';
import { applyReactionSummary } from '../use-note-reactions';

const summary = { 2764: { count: 2, current_user_reaction: 99 } };

describe( 'applyReactionSummary', () => {
	it( 'replaces the summary of the thread root', () => {
		const thread = {
			id: 1,
			reaction_summary: { 2764: { count: 1, current_user_reaction: 0 } },
			replies: [ { id: 2, reaction_summary: {} } ],
		};

		expect( applyReactionSummary( thread, 1, summary ) ).toEqual( {
			...thread,
			reaction_summary: summary,
		} );
	} );

	it( 'replaces the summary of a reply inside the thread', () => {
		const thread = {
			id: 1,
			reaction_summary: {},
			replies: [
				{ id: 2, reaction_summary: {} },
				{ id: 3, reaction_summary: {} },
			],
		};

		expect( applyReactionSummary( thread, 3, summary ) ).toEqual( {
			id: 1,
			reaction_summary: {},
			replies: [
				{ id: 2, reaction_summary: {} },
				{ id: 3, reaction_summary: summary },
			],
		} );
	} );

	it( 'leaves the cached thread untouched', () => {
		const thread = { id: 1, reaction_summary: {}, replies: [] };

		applyReactionSummary( thread, 1, summary );

		expect( thread.reaction_summary ).toEqual( {} );
	} );
} );
