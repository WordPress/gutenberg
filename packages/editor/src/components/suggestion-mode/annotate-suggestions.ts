/**
 * Decorate pending inline suggestions on the canvas.
 *
 * Phase 2 of the inline-suggestions work renders a suggested inline change as a
 * `core/suggestion` marker that lives in block content (Option B). This module
 * is the suggestion-mode counterpart to Notes' `useAnnotateBlocks`: it takes the
 * post's unresolved suggestion threads, re-derives each marker's live range from
 * the linked block's current content (`findSuggestionRange` — offsets are never
 * stored, so a marker survives unrelated edits elsewhere in the block), and
 * decorates the ranges through the annotations API. Decoration is runtime-only;
 * nothing is written back to block content.
 *
 * The bespoke overlay-diff layer still renders the older before/after
 * suggestions in parallel; the two coexist until that layer is retired.
 */
import { useMemo } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { getAttributeAtPath } from '../inline-markers';
import {
	findSuggestionFields,
	findSuggestionRange,
	useAnnotateSuggestions,
} from '../inline-suggestions';
import { findInlineOp } from './operations';
import { getSuggestionNote } from './suggestion-store';
import { useNoteThreads } from '../collab-sidebar/hooks';
import { store as editorStore } from '../../store';
import { unlock } from '../../lock-unlock';

interface SuggestionAnnotation {
	/** The note's id; `<id>:<n>` for each further field it marks. */
	id: string;
	clientId: string;
	attributeKey: string;
	start: number;
	end: number;
}

/**
 * Build the annotation ranges for a set of suggestion threads. Pure so it can
 * be unit-tested without React or the data stores.
 *
 * For each unresolved (`status: 'hold'`) thread whose payload carries an
 * `inline-suggestion` op, the marker's live range is re-derived from the linked
 * block's content by id. Threads with no inline-suggestion op (plain notes,
 * structural or whole-attribute suggestions) and markers that can no longer be
 * found in content are skipped.
 *
 * The annotations API keeps one decoration per character, so where ranges
 * overlap the later one wins. Ranges are ordered widest first, so an addition
 * stays highlighted around the suggestions nested in it, and the selected
 * thread last, so its highlight is never covered.
 *
 * @param threads            Note threads (suggestion comments).
 * @param getBlockAttributes Selector returning a block's attributes.
 * @param [selectedId]       Id of the selected note.
 * @return Ranges `{ id, clientId, attributeKey, start, end }`.
 */
export function suggestionAnnotations(
	threads: any[] | undefined,
	getBlockAttributes: ( clientId: string ) => any,
	selectedId?: number | string | null
) {
	if ( ! threads?.length ) {
		return [];
	}
	const out: SuggestionAnnotation[] = [];
	for ( const thread of threads ) {
		if ( thread.status !== 'hold' || ! thread.blockClientId ) {
			continue;
		}
		const payload = getSuggestionNote( thread )?.payload;
		const op = findInlineOp( payload?.operations );
		if ( ! op?.attribute ) {
			continue;
		}
		const attributes = getBlockAttributes( thread.blockClientId );
		if ( ! attributes ) {
			continue;
		}
		// Every field that carries the marker: a suggestion on a table row
		// marks its cells, and a cell's path moves with the rows above it.
		findSuggestionFields( attributes, thread.id ).forEach(
			( attributeKey, index ) => {
				const range = findSuggestionRange(
					getAttributeAtPath( attributes, attributeKey ),
					thread.id
				);
				if ( range ) {
					out.push( {
						id: index
							? `${ thread.id }:${ index }`
							: String( thread.id ),
						clientId: thread.blockClientId,
						attributeKey,
						start: range.start,
						end: range.end,
					} );
				}
			}
		);
	}
	const isSelected = ( range: { id: string } ) =>
		selectedId !== undefined &&
		selectedId !== null &&
		range.id.split( ':' )[ 0 ] === String( selectedId );
	return out.sort(
		( a, b ) =>
			Number( isSelected( a ) ) - Number( isSelected( b ) ) ||
			b.end - b.start - ( a.end - a.start )
	);
}

/**
 * The threads to decorate: only the selected one. A marker's own class draws
 * every suggestion, and the decoration inside it is painted transparent, so
 * decorating the rest shows nothing. It still costs: each keystroke into a
 * marker moves its range, an annotations store change that re-runs the
 * annotation props of every block and rich text, on every collaborating peer.
 *
 * @param threads    Note threads (suggestion comments).
 * @param selectedId Id of the selected note.
 * @return The selected thread, or none.
 */
function threadsToAnnotate(
	threads: any[] | undefined,
	selectedId?: number | string | null
): any[] {
	if (
		! threads?.length ||
		selectedId === undefined ||
		selectedId === null
	) {
		return [];
	}
	return threads.filter(
		( thread ) => String( thread.id ) === String( selectedId )
	);
}

/**
 * Resolve and decorate the selected inline suggestion's range.
 *
 * @param allThreads Note threads (suggestion comments).
 */
export function useAnnotateSuggestionThreads( allThreads: any[] ) {
	const { getBlockAttributes } = useSelect( blockEditorStore );
	const selectedId = useSelect(
		( select ) => unlock( select( editorStore ) ).getSelectedNote(),
		[]
	);
	const threads = useMemo(
		() => threadsToAnnotate( allThreads, selectedId ),
		[ allThreads, selectedId ]
	);

	// Reactive signature of the resolved ranges. Computed inside `useSelect`
	// so it recomputes whenever a tracked block's content changes (a marker's
	// derived range can move), not only when `threads` changes. Without this,
	// a marker written straight to content *after* its comment already exists
	// (the suggest-delete flow: create comment, then wrap the range) would not
	// be decorated until the next unrelated `threads` update or a remount —
	// which is why the strikethrough only appeared after toggling the code
	// editor. Notes avoids this because it keeps a stored-offset fallback;
	// suggestion markers are content-only, so the range must be re-derived
	// reactively. Mirrors the presence-signature pattern in `suggestion-note-gc.ts`.
	const signature = useSelect(
		( select ) =>
			suggestionAnnotations(
				threads,
				select( blockEditorStore ).getBlockAttributes,
				selectedId
			)
				.map(
					( range ) =>
						`${ range.id }:${ range.clientId }:${ range.attributeKey }:${ range.start }:${ range.end }`
				)
				.join( '|' ),
		[ threads, selectedId ]
	);

	const annotations = useMemo(
		() => suggestionAnnotations( threads, getBlockAttributes, selectedId ),
		// `signature` fully determines the ranges; `threads` and
		// `getBlockAttributes` are read through it. Depending on them directly
		// would recompute on every block-editor store tick.
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[ signature ]
	);
	useAnnotateSuggestions( annotations );
}

/**
 * Invisible component that decorates the selected pending inline suggestion.
 * Mounted once inside the suggestion overlay provider so suggestion markers are
 * visible to everyone viewing the post (author, reviewers, the suggester after
 * a reload), in any editor intent — not just while editing in Suggestion mode.
 *
 * @return {null} Renders nothing.
 */
export default function SuggestionAnnotations() {
	const postId = useSelect(
		( select ) => select( editorStore ).getCurrentPostId(),
		[]
	);
	const { unresolvedNotes } = useNoteThreads( postId );
	useAnnotateSuggestionThreads( unresolvedNotes );
	return null;
}
