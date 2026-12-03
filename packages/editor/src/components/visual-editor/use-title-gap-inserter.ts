import type { RefCallback } from 'react';
import { useRefEffect } from '@wordpress/compose';
import { useRegistry, useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { unlock } from '../../lock-unlock';

const TITLE_WRAPPER_SELECTOR = '.editor-visual-editor__post-title-wrapper';
const BLOCK_LIST_LAYOUT_SELECTOR =
	'.block-editor-block-list__layout.is-root-container';
const QUICK_INSERTER_SELECTOR = '.block-editor-inserter__quick-inserter';
const EXPANDED_INSERTER_TOGGLE_SELECTOR =
	'.block-editor-block-list__insertion-point-inserter .block-editor-inserter__toggle[aria-expanded="true"]';

/**
 * Whether the title-gap inserter menu is open or opening.
 * The insertion point and quick inserter render in the parent document
 * (outside the canvas iframe); the toggle's aria-expanded covers the
 * brief gap before the menu mounts.
 *
 * @param doc Canvas document.
 * @return True when the quick inserter is open or opening.
 */
function isTitleGapInserterMenuActive( doc: Document ): boolean {
	const parentDoc = doc.defaultView?.frameElement?.ownerDocument;
	const docs = parentDoc ? [ doc, parentDoc ] : [ doc ];

	return docs.some(
		( checkDoc ) =>
			!! checkDoc.querySelector( QUICK_INSERTER_SELECTOR ) ||
			!! checkDoc.querySelector( EXPANDED_INSERTER_TOGGLE_SELECTOR )
	);
}

/**
 * Hides the title-gap insertion point when it is the visible cue.
 *
 * @param registry Data registry.
 */
function hideTitleGapInsertionPoint(
	registry: ReturnType< typeof useRegistry >
): void {
	const blockEditorSelect = registry.select( blockEditorStore );
	const insertionPoint = blockEditorSelect.isBlockInsertionPointVisible()
		? blockEditorSelect.getBlockInsertionPoint()
		: null;

	// Hide only the title-gap insertion point so we don't dismiss
	// unrelated in-between inserters. Leaving it visible lets the
	// pointer-events overlay steal clicks on the first block
	// (e.g. shift+click multi-selection inside a Group).
	if (
		insertionPoint?.__unstableWithInserter &&
		insertionPoint.rootClientId === '' &&
		insertionPoint.index === 0
	) {
		registry.dispatch( blockEditorStore ).hideInsertionPoint();
	}
}

/**
 * Shows the block inserter when hovering the gap between the post title
 * and the first block in the post editor.
 *
 * @param enabled Whether the hook is enabled.
 * @return Ref callback that attaches the hover listener.
 */
export function useTitleGapInserter(
	enabled: boolean
): RefCallback< HTMLElement > {
	const registry = useRegistry();
	const isDisabled = useSelect( ( select ) => {
		const { getSettings, isZoomOut } = unlock( select( blockEditorStore ) );
		const settings = getSettings();
		return (
			settings.isDistractionFree || settings.isPreviewMode || isZoomOut()
		);
	}, [] );

	return useRefEffect< HTMLElement >(
		( node ) => {
			if ( ! enabled || isDisabled ) {
				return;
			}

			/**
			 * Shows or hides the title-gap insertion point from pointer position.
			 *
			 * @param event Pointer move event from the canvas.
			 */
			function onMouseMove( event: MouseEvent ): void {
				const blockEditorSelect = registry.select( blockEditorStore );
				const { getBlockOrder, isMultiSelecting, getTemplateLock } =
					unlock( blockEditorSelect );
				const { showInsertionPoint, hideInsertionPoint } =
					registry.dispatch( blockEditorStore );

				if ( isMultiSelecting() ) {
					// Clear a stuck title-gap overlay so it cannot intercept
					// shift+click multi-selection on the first block.
					hideTitleGapInsertionPoint( registry );
					return;
				}

				if ( getTemplateLock( '' ) ) {
					hideInsertionPoint();
					return;
				}

				const blockOrder = getBlockOrder( '' );
				if ( blockOrder.length === 0 ) {
					hideInsertionPoint();
					return;
				}

				const { ownerDocument } = node;
				const titleWrapper = ownerDocument.querySelector(
					TITLE_WRAPPER_SELECTOR
				);
				const blockListLayout = ownerDocument.querySelector(
					BLOCK_LIST_LAYOUT_SELECTOR
				);

				if ( ! titleWrapper || ! blockListLayout ) {
					return;
				}

				const firstBlock =
					blockListLayout.querySelector( ':scope > .wp-block' );
				if ( ! firstBlock ) {
					hideInsertionPoint();
					return;
				}

				const titleRect = titleWrapper.getBoundingClientRect();
				const firstBlockRect = firstBlock.getBoundingClientRect();
				const layoutRect = blockListLayout.getBoundingClientRect();
				const { clientY, clientX } = event;

				const isInTitleGap =
					clientY > titleRect.bottom &&
					clientY < firstBlockRect.top &&
					clientX >= layoutRect.left &&
					clientX <= layoutRect.right;

				if ( isInTitleGap ) {
					showInsertionPoint( '', 0, {
						__unstableWithInserter: true,
					} );
					return;
				}

				// Keep the insertion point mounted while the quick inserter
				// menu is open or opening; hiding it would unmount the menu.
				if ( isTitleGapInserterMenuActive( ownerDocument ) ) {
					return;
				}

				hideTitleGapInsertionPoint( registry );
			}

			/**
			 * Clears the title-gap cue before a click reaches a block.
			 * A stuck parent-document overlay can otherwise steal WebKit
			 * shift+click multi-selection inside the first block.
			 *
			 * @param event Pointer down event from the canvas.
			 */
			function onMouseDown( event: MouseEvent ): void {
				const target = event.target;
				if (
					target instanceof Element &&
					target.closest(
						'.block-editor-block-list__insertion-point-inserter'
					)
				) {
					return;
				}
				hideTitleGapInsertionPoint( registry );
			}

			node.addEventListener( 'mousemove', onMouseMove );
			node.addEventListener( 'mousedown', onMouseDown );

			return () => {
				node.removeEventListener( 'mousemove', onMouseMove );
				node.removeEventListener( 'mousedown', onMouseDown );
				// Clear a stuck title-gap cue when the hook disables (e.g.
				// distraction-free / zoom-out) or the effect re-runs.
				hideTitleGapInsertionPoint( registry );
			};
		},
		[ enabled, isDisabled, registry ]
	);
}
