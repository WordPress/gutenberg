/**
 * Why accepting a block suggestion is refused, worded for the reviewer. Accept checks before recording a decision, so a refused
 * suggestion stays pending and can still be rejected.
 */
import { __ } from '@wordpress/i18n';
import { markerForNote, proposedAttributes } from './marker';
import {
	findAttributeOperationProblem,
	findInlineOp,
	findStructuralOp,
	proposalMatchesOperations,
} from './operations';
import type { SuggestionPayload } from './operations';

/** The marker each structural operation is saved from. */
export const STRUCTURAL_MARKER_TYPES: Record< string, string > = {
	'block-remove': 'pending-remove',
	'block-insert-after': 'pending-insert',
	'block-move': 'pending-move',
};

/**
 * The notice for an accept that cannot go ahead, or null when it can.
 *
 * @param args            Arguments.
 * @param args.blockName  Name of the target block.
 * @param args.attributes The target block's current attributes.
 * @param args.commentId  The suggestion's note.
 * @param args.payload    The suggestion payload.
 * @return The notice, or null.
 */
export function getAttributeApplyRefusal( {
	blockName,
	attributes,
	commentId,
	payload,
}: {
	blockName: string | null | undefined;
	attributes: Record< string, any > | null | undefined;
	commentId: number | string;
	payload: SuggestionPayload;
} ): string | null {
	const attributeOps = payload.operations.filter(
		( op ) => op?.type === 'attribute-set'
	);
	/*
	 * An inline suggestion is a marker in the text and proposes no attribute
	 * value. The editor never writes the two into one note, and the summary
	 * a reviewer reads describes only the inline change.
	 */
	if ( findInlineOp( payload.operations ) ) {
		return attributeOps.length === 0
			? null
			: __(
					'This suggestion proposes a change this block does not support. Reject it to close the note.'
				);
	}
	const structuralOp = findStructuralOp( payload.operations );
	const marker = markerForNote( attributes, commentId );
	const proposal = proposedAttributes( marker );
	const proposesValues = attributeOps.length > 0 || !! proposal;
	if ( ! structuralOp && ! proposesValues ) {
		return null;
	}
	if ( ! marker ) {
		return __(
			'This suggestion is no longer in the post. Reject it to close the note.'
		);
	}
	if (
		structuralOp &&
		marker.type !== STRUCTURAL_MARKER_TYPES[ structuralOp.type ]
	) {
		return __(
			'This suggestion no longer matches the post. Reload and try again, or reject it.'
		);
	}
	// Accepting a removal takes the block out: no value is applied.
	if ( structuralOp?.type === 'block-remove' || ! proposesValues ) {
		return null;
	}
	/*
	 * The reviewer reads the proposal off the block and the summary off the
	 * note. When they differ there is no telling which one was accepted.
	 */
	if ( ! proposalMatchesOperations( attributes, proposal, attributeOps ) ) {
		return __(
			'This suggestion no longer matches the post. Reload and try again, or reject it.'
		);
	}
	/*
	 * The values were proposed for the block type the payload names. On
	 * another type the same attribute name can mean something else.
	 */
	if (
		typeof payload.blockName === 'string' &&
		payload.blockName !== blockName
	) {
		return __(
			'This block changed type after the suggestion was made. Reject it to close the note.'
		);
	}
	const problem = findAttributeOperationProblem(
		blockName,
		attributeOps,
		attributes
	);
	if ( ! problem ) {
		return null;
	}
	return problem === 'unsafe-value'
		? __(
				'This suggestion proposes a value that is not allowed here. Reject it to close the note.'
			)
		: __(
				'This suggestion proposes a change this block does not support. Reject it to close the note.'
			);
}
