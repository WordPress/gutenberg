import clsx from 'clsx';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { useMergeRefs, useRefEffect } from '@wordpress/compose';
import { forwardRef } from '@wordpress/element';
import type { ForwardedRef, ReactElement, RefCallback } from 'react';
import useEditableRoot from './use-editable-root';
import useHomeEnd from './use-home-end';
import useMultiSelection from './use-multi-selection';
import useTabNav from './use-tab-nav';
import useUndoAutomaticChange from './use-undo-automatic-change';
import useArrowNav from './use-arrow-nav';
import { usePreviewModeNav } from './use-preview-mode-nav';
import useSelectAll from './use-select-all';
import useDragSelection from './use-drag-selection';
import useSelectionObserver from './use-selection-observer';
import useUndoKeyboardSlide from './use-undo-keyboard-slide';
import useRestoreTapCaret from './use-restore-tap-caret';
import usePreventFocusCapture from './use-prevent-focus-capture';
import useEditableRootEventHandlers from './use-editable-root-event-handlers';
import useClickSelection from './use-click-selection';
import useInput from './use-input';
import useClipboardHandler from './use-clipboard-handler';
import { store as blockEditorStore } from '../../store';
import { useMultiBlockFormatShortcuts } from '../rich-text/multi-block-format-edit';
import type { WritingFlowProps } from './types';

export function useWritingFlow(): [
	ReactElement,
	RefCallback< HTMLElement >,
	ReactElement,
] {
	const [ before, ref, after ] = useTabNav();
	const { hasMultiSelection, isPreviewMode } = useSelect( ( select ) => {
		const { hasMultiSelection: _hasMultiSelection, getSettings } =
			select( blockEditorStore );
		return {
			hasMultiSelection: _hasMultiSelection(),
			isPreviewMode: !! getSettings().isPreviewMode,
		};
	}, [] );

	/*
	 * A preview only shows the content. What selects blocks, puts a caret
	 * in them, or changes them from the keyboard, the clipboard or a drop
	 * is left out of it, so the canvas behaves as a page in a browser does:
	 * text is selected and copied as text, and nothing is written.
	 */
	const forEditing = < T, >( editingRef: T ) =>
		isPreviewMode ? undefined : editingRef;

	return [
		before,
		useMergeRefs( [
			// Same-node listeners run in registration order, and the undo of
			// an automatic change must claim Escape before the tab-nav
			// listeners step out of the canvas.
			forEditing( useUndoAutomaticChange() ),
			ref,
			forEditing( useEditableRootEventHandlers() ),
			forEditing( useClipboardHandler() ),
			forEditing( useMultiBlockFormatShortcuts() ),
			forEditing( useInput() ),
			forEditing( useEditableRoot() ),
			forEditing( useHomeEnd() ),
			useDragSelection(),
			// Before the selection observer, which then reads the caret put
			// back.
			forEditing( useRestoreTapCaret() ),
			forEditing( useSelectionObserver() ),
			forEditing( useUndoKeyboardSlide() ),
			usePreventFocusCapture(),
			forEditing( useClickSelection() ),
			forEditing( useMultiSelection() ),
			forEditing( useSelectAll() ),
			useArrowNav(),
			usePreviewModeNav(),
			useRefEffect< HTMLElement >(
				( node ) => {
					node.tabIndex = 0;
					// The DOM stringifies the boolean.
					node.dataset.hasMultiSelection =
						hasMultiSelection as unknown as string;
					// The wrapper is the canvas root: an editing host while
					// a selection spans blocks or the selected block
					// supports `editableRoot`, explicitly not one otherwise,
					// so it can always be found as the outermost editable
					// ancestor of a field.
					if ( ! node.hasAttribute( 'contenteditable' ) ) {
						node.contentEditable = false as unknown as string;
					}

					if ( ! hasMultiSelection ) {
						return () => {
							delete node.dataset.hasMultiSelection;
						};
					}

					node.setAttribute(
						'aria-label',
						__( 'Multiple selected blocks' )
					);

					return () => {
						delete node.dataset.hasMultiSelection;
						// The wrapper may remain the editing host (the
						// collapsed block supports `editableRoot`): keep it
						// named, as the textbox role requires.
						if ( node.contentEditable === 'true' ) {
							node.setAttribute(
								'aria-label',
								__( 'Editor canvas' )
							);
						} else {
							node.removeAttribute( 'aria-label' );
						}
					};
				},
				[ hasMultiSelection ]
			),
		] ),
		after,
	];
}

function WritingFlow(
	{ children, ...props }: WritingFlowProps,
	forwardedRef: ForwardedRef< HTMLDivElement >
) {
	const [ before, ref, after ] = useWritingFlow();
	return (
		<>
			{ before }
			<div
				{ ...props }
				ref={ useMergeRefs( [ ref, forwardedRef ] ) }
				className={ clsx(
					props.className,
					'block-editor-writing-flow'
				) }
			>
				{ children }
			</div>
			{ after }
		</>
	);
}

/**
 * Handles selection and navigation across blocks. This component should be
 * wrapped around BlockList.
 *
 * @param {Object}  props          Component properties.
 * @param {Element} props.children Children to be rendered.
 */
export default forwardRef( WritingFlow );
