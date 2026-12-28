/**
 * Suggestions that a decision on another one took out of the post, such as a
 * deletion inside a rejected addition.
 *
 * Their notes still await a decision: nobody made one, and only the server
 * marks a note outdated, when the post is saved. Until then the editor shows
 * them as outdated. That is derived, never written: undo puts the anchor back,
 * and the suggestion is open again.
 */
import { store as blockEditorStore } from '@wordpress/block-editor';
import {
	describeAnchor,
	getAnchorIndex,
	isAnchorPresent,
} from './anchor-index';
import type { AnchorIndex } from './anchor-index';
import { getSuggestionDecisionState } from './decision-state';
import { getSuggestionNote } from './suggestion-store';

/**
 * Remember which suggestions a decision removed. Call it in the same
 * `registry.batch()` as the change, so the editor renders with the answer.
 *
 * @param registry Data registry.
 * @param before   The anchors before the change.
 * @param decided  Ids of the suggestions that were decided.
 */
export function rememberRemovedByDecision(
	registry: any,
	before: AnchorIndex,
	decided: Iterable< string >
) {
	const after = getAnchorIndex( registry.select( blockEditorStore ), true );
	const { removedByDecision } = getSuggestionDecisionState( registry );
	for ( const id of before.inline ) {
		if ( ! after.inline.has( id ) ) {
			removedByDecision.add( id );
		}
	}
	for ( const key of before.structural ) {
		if ( ! after.structural.has( key ) ) {
			removedByDecision.add( key.slice( key.lastIndexOf( ':' ) + 1 ) );
		}
	}
	for ( const id of decided ) {
		removedByDecision.delete( id );
	}
}

/**
 * Whether a decision on another suggestion left a pending one with nothing to
 * decide.
 *
 * @param registry    Data registry.
 * @param blockEditor Block editor selectors.
 * @param note        Note comment record.
 * @return True when it did.
 */
export function isRemovedByDecision(
	registry: object,
	blockEditor: any,
	note: any
): boolean {
	if (
		! note ||
		! getSuggestionDecisionState( registry ).removedByDecision.has(
			String( note.id )
		) ||
		! getSuggestionNote( note )?.awaitingDecision
	) {
		return false;
	}
	const anchor = describeAnchor( note );
	return (
		!! anchor &&
		! isAnchorPresent( note, anchor, getAnchorIndex( blockEditor, true ) )
	);
}
