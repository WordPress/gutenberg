import type { Flip } from '@wordpress/image-editor';

/** How far one step of a fine rotation control turns the image, in degrees. */
export const FINE_ROTATION_STEP = 0.5;

/**
 * How far inside the limit a stored rotation is kept.
 *
 * A rotation that lands exactly on the limit sits halfway between two
 * quarter turns (45, 135 and so on). The quarter turn a rotation belongs to
 * is worked out by rounding, so on the next render it can round the other
 * way, the offset changes sign, and each further edit pushes the rotation
 * past its range. Stopping just short keeps it with the same quarter turn.
 */
const LIMIT_PULLBACK = 0.01;

const EPSILON = 1e-6;

// One flipped axis mirrors the image, so a clockwise turn in the state
// looks counter-clockwise on screen. Two flipped axes cancel out.
function getVisualDirection( flip: Flip ): 1 | -1 {
	return flip.horizontal !== flip.vertical ? -1 : 1;
}

/**
 * The fine rotation the person sees: how far the image is turned from its
 * nearest quarter turn, positive for clockwise on screen whichever way the
 * image is flipped.
 *
 * A rotation stored just inside the limit reads as the limit itself, so a
 * control set to its end shows its end.
 *
 * @param rotation  The rotation in the state, in degrees.
 * @param flip      The flip in the state.
 * @param maxOffset How far fine rotation goes either way, in degrees.
 * @return The offset from the nearest quarter turn, in degrees.
 */
export function getFineRotationOffset(
	rotation: number,
	flip: Flip,
	maxOffset: number
): number {
	const quarterTurn = Math.round( rotation / 90 ) * 90;
	const offset = ( rotation - quarterTurn ) * getVisualDirection( flip );
	return Math.abs( offset ) >= maxOffset - LIMIT_PULLBACK - EPSILON
		? Math.sign( offset ) * maxOffset
		: offset;
}

/**
 * The rotation to store so the image shows the fine rotation `offset`,
 * keeping the quarter turn it is on.
 *
 * @param rotation  The rotation in the state, in degrees.
 * @param flip      The flip in the state.
 * @param offset    The offset to show, in degrees, clockwise on screen.
 * @param maxOffset How far fine rotation goes either way, in degrees.
 * @return The rotation to pass to `setRotation`.
 */
export function getRotationForOffset(
	rotation: number,
	flip: Flip,
	offset: number,
	maxOffset: number
): number {
	const quarterTurn = Math.round( rotation / 90 ) * 90;
	const limit = maxOffset - LIMIT_PULLBACK;
	const held = Math.max( -limit, Math.min( limit, offset ) );
	return quarterTurn + held * getVisualDirection( flip );
}

/**
 * A typed fine rotation, moved to the nearest step and held to the range.
 *
 * @param value     The typed offset, in degrees.
 * @param maxOffset How far fine rotation goes either way, in degrees.
 * @return The offset a control would show for it.
 */
export function clampFineRotationOffset(
	value: number,
	maxOffset: number
): number {
	const stepped =
		Math.round( value / FINE_ROTATION_STEP ) * FINE_ROTATION_STEP;
	return Math.max( -maxOffset, Math.min( maxOffset, stepped ) );
}
