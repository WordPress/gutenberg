import getComputedStyle from './get-computed-style';
import isRTL from './is-rtl';
import getRangeHeight from './get-range-height';
import getRectangleFromRange from './get-rectangle-from-range';
import isSelectionForward from './is-selection-forward';
import hiddenCaretRangeFromPoint from './hidden-caret-range-from-point';
import { assertIsDefined } from '../utils/assert-is-defined';
import isInputOrTextArea from './is-input-or-text-area';

/**
 * Check whether the selection is at the edge of the container. Checks for
 * horizontal position by default. Set `onlyVertical` to true to check only
 * vertically.
 *
 * @param container    Focusable element.
 * @param isReverse    Set to true to check left, false to check right.
 * @param onlyVertical Set to true to check only vertical position.
 *
 * @return True if at the edge, false if not.
 */
export default function isEdge(
	container: HTMLElement,
	isReverse: boolean,
	onlyVertical: boolean = false
): boolean {
	if (
		isInputOrTextArea( container ) &&
		typeof container.selectionStart === 'number'
	) {
		if ( container.selectionStart !== container.selectionEnd ) {
			return false;
		}

		if ( isReverse ) {
			return container.selectionStart === 0;
		}

		return container.value.length === container.selectionStart;
	}

	if ( ! container.isContentEditable ) {
		return true;
	}

	const { ownerDocument } = container;
	const { defaultView } = ownerDocument;

	assertIsDefined( defaultView, 'defaultView' );
	const selection = defaultView.getSelection();

	if ( ! selection || ! selection.rangeCount ) {
		return false;
	}

	const range = selection.getRangeAt( 0 );
	const collapsedRange = range.cloneRange();
	const isForward = isSelectionForward( selection );
	const isCollapsed = selection.isCollapsed;

	// Collapse in direction of selection.
	if ( ! isCollapsed ) {
		collapsedRange.collapse( ! isForward );
	}

	const collapsedRangeRect = getRectangleFromRange( collapsedRange );
	const rangeRect = getRectangleFromRange( range );

	if ( ! collapsedRangeRect || ! rangeRect ) {
		return false;
	}

	// Only consider the multiline selection at the edge if the direction is
	// towards the edge. The selection is multiline if it is taller than the
	// collapsed  selection.
	const rangeHeight = getRangeHeight( range );
	if (
		! isCollapsed &&
		rangeHeight &&
		rangeHeight > collapsedRangeRect.height &&
		isForward === isReverse
	) {
		return false;
	}

	const { writingMode } = getComputedStyle( container );
	const isVerticalWritingMode =
		writingMode === 'vertical-rl' || writingMode === 'vertical-lr';

	const contentRange = ownerDocument.createRange();
	contentRange.selectNodeContents( container );

	if ( isVerticalWritingMode ) {
		const isReverseDir = isRTL( container ) ? ! isReverse : isReverse;
		const isVerticalRL = writingMode === 'vertical-rl';
		let checkLeft = isReverseDir;
		if ( onlyVertical ) {
			checkLeft = isVerticalRL ? ! isReverse : isReverse;
		}
		const hasLineBeyond = Array.from( contentRange.getClientRects() ).some(
			( rect ) =>
				rect.width > 0 &&
				( checkLeft
					? rect.right <= rangeRect.left + 1
					: rect.left >= rangeRect.right - 1 )
		);

		if ( hasLineBeyond ) {
			return false;
		}

		if ( ! onlyVertical ) {
			return true;
		}

		const containerRect = container.getBoundingClientRect();
		const x = isReverse ? rangeRect.left + 1 : rangeRect.right - 1;
		const y = isReverseDir
			? containerRect.top + 1
			: containerRect.bottom - 1;

		const testRange = hiddenCaretRangeFromPoint(
			ownerDocument,
			x,
			y,
			container
		);

		if ( ! testRange || ! container.contains( testRange.startContainer ) ) {
			return false;
		}

		const testRect = getRectangleFromRange( testRange );

		if ( ! testRect ) {
			return false;
		}

		const verticalSide = isReverseDir ? 'top' : 'bottom';
		const horizontalSide = isReverse ? 'left' : 'right';
		const verticalDiff =
			testRect[ verticalSide ] - collapsedRangeRect[ verticalSide ];
		const horizontalDiff =
			testRect[ horizontalSide ] - rangeRect[ horizontalSide ];

		return Math.abs( verticalDiff ) <= 1 && Math.abs( horizontalDiff ) <= 1;
	}

	// A line above the selection (or below, when going down) means it is not
	// at the vertical edge. Unlike hit-testing a point, a range measures
	// lines outside the viewport too.
	const hasLineBeyond = Array.from( contentRange.getClientRects() ).some(
		( rect ) =>
			rect.height > 0 &&
			( isReverse
				? rect.bottom <= rangeRect.top + 1
				: rect.top >= rangeRect.bottom - 1 )
	);

	if ( hasLineBeyond ) {
		return false;
	}

	if ( onlyVertical ) {
		return true;
	}

	// In the case of RTL scripts, the horizontal edge is at the opposite side.
	const isReverseDir = isRTL( container ) ? ! isReverse : isReverse;
	const containerRect = container.getBoundingClientRect();

	// The selection is on the edge line. To check if it is at the horizontal
	// edge of that line, we hit-test a point at the container's edge on that
	// line and check if the caret there has the same position. This proves
	// better than a DOM-based calculation, since it ignores empty text nodes
	// and a trailing line break element. The line is within the viewport when
	// the selection is; otherwise the browser handles the key.
	const x = isReverseDir ? containerRect.left + 1 : containerRect.right - 1;
	const y = isReverse ? rangeRect.top + 1 : rangeRect.bottom - 1;

	const testRange = hiddenCaretRangeFromPoint(
		ownerDocument,
		x,
		y,
		container
	);

	if ( ! testRange || ! container.contains( testRange.startContainer ) ) {
		return false;
	}

	const testRect = getRectangleFromRange( testRange );

	if ( ! testRect ) {
		return false;
	}

	const verticalSide = isReverse ? 'top' : 'bottom';
	const horizontalSide = isReverseDir ? 'left' : 'right';
	const verticalDiff = testRect[ verticalSide ] - rangeRect[ verticalSide ];
	const horizontalDiff =
		testRect[ horizontalSide ] - collapsedRangeRect[ horizontalSide ];

	// Allow the position to be 1px off.
	const hasVerticalDiff = Math.abs( verticalDiff ) <= 1;
	const hasHorizontalDiff = Math.abs( horizontalDiff ) <= 1;

	return hasVerticalDiff && hasHorizontalDiff;
}
