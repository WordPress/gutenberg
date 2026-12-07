import { useEffect, useRef, useState } from '@wordpress/element';
import {
	getInputBounds,
	getInputCommitValue,
	type CropInputRange,
} from './crop-input-utils';

export interface UseDeferredCommitArgs {
	value: number;
	range: CropInputRange;
	commitStep: number;
	onCommit: ( value: number ) => void;
	/**
	 * Whether valid drafts should be committed on every change. Disable for
	 * controls that show a draft preview and commit only on blur/Enter.
	 */
	commitOnChange?: boolean;
	/**
	 * Called with the parsed draft value while `commitOnChange` is false.
	 * Receives `null` when the draft is not currently commit-valid.
	 */
	onPreview?: ( value: number | null ) => void;
	/**
	 * Called on focus, before any draft handling. Use to suspend
	 * side-effects that should treat the whole focus → blur cycle as one
	 * session — e.g. pausing the editor's auto-history debounce.
	 */
	onSessionStart?: () => void;
	/**
	 * Called on blur, Enter, or Escape, even if the user did not change
	 * anything. Pair with `onSessionStart` to bound an
	 * edit session.
	 */
	onSessionEnd?: () => void;
	/**
	 * Changes whenever what is being edited changes by any means, such as
	 * an undo. A draft that is only being previewed is dropped when it
	 * does, even if this field's own value came out the same, because the
	 * draft was typed against something that is no longer there.
	 */
	resyncKey?: unknown;
}

export interface UseDeferredCommitReturn {
	value: string;
	min: number | undefined;
	max: number | undefined;
	onFocus: () => void;
	onBlur: () => void;
	onChange: ( next: string | undefined ) => void;
	onKeyDown: ( event: React.KeyboardEvent< HTMLInputElement > ) => void;
}

/**
 * Drive the numeric crop input's commit lifecycle from a single hook.
 *
 * Default mode is live commit: valid drafts fire `onCommit` on every change
 * so the canvas tracks typing. When `commitOnChange` is false, valid drafts
 * call `onPreview` instead and the real `onCommit` waits for blur/Enter —
 * use this for controls that paint a draft preview rectangle on the canvas
 * rather than changing the crop on every keystroke.
 *
 * In both modes the displayed value is sovereign while focused: what the
 * user types stays, and the input is never replaced by an external state
 * change during a live-commit focus session. (Preview-mode focus sessions
 * are resync'd by the effect below when the crop changes underneath.)
 *
 * On blur or Enter, a user-edited numeric draft is clamped to the current
 * bounds and committed, and the session ends. Escape restores the value
 * captured on focus.
 *
 * @param args                Hook arguments.
 * @param args.value
 * @param args.range
 * @param args.commitStep
 * @param args.onCommit
 * @param args.commitOnChange
 * @param args.onPreview
 * @param args.onSessionStart
 * @param args.onSessionEnd
 * @param args.resyncKey
 * @return Spreadable handlers + display value for a number input.
 */
export function useDeferredCommit( {
	value,
	range,
	commitStep,
	onCommit,
	commitOnChange = true,
	onPreview,
	onSessionStart,
	onSessionEnd,
	resyncKey,
}: UseDeferredCommitArgs ): UseDeferredCommitReturn {
	const [ focused, setFocused ] = useState( false );
	const [ draft, setDraft ] = useState( '' );
	const draftRef = useRef( '' );
	const skipBlurCommitRef = useRef( false );
	const initialValueRef = useRef( value );
	const lastCommittedDraftValueRef = useRef< number | null >( null );
	const hasUserEditedDraftRef = useRef( false );
	const onPreviewRef = useRef( onPreview );
	const onSessionEndRef = useRef( onSessionEnd );
	// Tracks whether `onSessionEnd` has already fired for the current focus
	// session, so Enter/Escape and the subsequent blur do not double-fire.
	const sessionEndedRef = useRef( true );
	// Set when Escape cancels a draft the field's range does not allow.
	// The number control then tidies that draft up as it loses focus and
	// reports the result as a change, which would bring the cancelled
	// value back. Cleared on the next focus.
	const wasCancelledRef = useRef( false );
	const resyncKeyRef = useRef( resyncKey );
	const bounds = getInputBounds( value, range, commitStep );

	useEffect( () => {
		onPreviewRef.current = onPreview;
		onSessionEndRef.current = onSessionEnd;
	}, [ onPreview, onSessionEnd ] );

	useEffect( () => {
		return () => {
			if ( sessionEndedRef.current ) {
				return;
			}
			sessionEndedRef.current = true;
			onPreviewRef.current?.( null );
			onSessionEndRef.current?.();
		};
	}, [] );

	// Preview-mode resync: if the crop changes underneath a focused
	// preview (rotation, undo, sibling commit), the visible draft no longer
	// corresponds to anything meaningful — the "baseline + edit" math
	// against the old `value` produces a preview rectangle that misrepresents
	// what would commit. Reset to the new baseline and clear the preview.
	// Live-commit mode keeps the typed draft because there, the draft IS the
	// commit and external state changes during focus are deliberately ignored.
	useEffect( () => {
		const hasResyncKeyChanged = resyncKeyRef.current !== resyncKey;
		resyncKeyRef.current = resyncKey;
		if (
			commitOnChange ||
			! focused ||
			( ! hasResyncKeyChanged &&
				bounds.value === initialValueRef.current )
		) {
			return;
		}
		initialValueRef.current = bounds.value;
		lastCommittedDraftValueRef.current = null;
		hasUserEditedDraftRef.current = false;
		draftRef.current = String( bounds.value );
		setDraft( String( bounds.value ) );
		onPreviewRef.current?.( null );
	}, [ bounds.value, commitOnChange, focused, resyncKey ] );

	// Live mode remembers the value it last committed so the same value is
	// not committed twice. If the value then changes by other means, such
	// as an undo, that memory is wrong: typing the same value again has to
	// commit it. The draft on screen is no longer the person's latest word
	// either, so leaving the field must not put it back.
	useEffect( () => {
		if (
			commitOnChange &&
			focused &&
			lastCommittedDraftValueRef.current !== null &&
			bounds.value !== lastCommittedDraftValueRef.current
		) {
			lastCommittedDraftValueRef.current = null;
			hasUserEditedDraftRef.current = false;
		}
	}, [ bounds.value, commitOnChange, focused ] );

	const endSession = () => {
		if ( sessionEndedRef.current ) {
			return;
		}
		sessionEndedRef.current = true;
		onSessionEndRef.current?.();
	};

	const commitValue = (
		nextValue: string,
		options: { clampToBounds?: boolean; updateDraft?: boolean } = {}
	): boolean => {
		const commitValueCandidate = getInputCommitValue(
			nextValue,
			bounds,
			commitStep,
			options.clampToBounds
		);
		if ( commitValueCandidate === null ) {
			return false;
		}

		if ( options.updateDraft ) {
			draftRef.current = String( commitValueCandidate );
			setDraft( String( commitValueCandidate ) );
		}
		if ( lastCommittedDraftValueRef.current !== commitValueCandidate ) {
			onCommit( commitValueCandidate );
		}
		lastCommittedDraftValueRef.current = commitValueCandidate;
		return true;
	};

	// Lightweight twin of `commitValue` — runs the same parse + step snap
	// but only notifies the consumer; the hook's commit bookkeeping
	// (lastCommittedDraftValueRef) stays untouched until blur/Enter.
	const previewValue = ( nextValue: string ) => {
		const previewValueCandidate = getInputCommitValue(
			nextValue,
			bounds,
			commitStep
		);
		onPreview?.( previewValueCandidate );
	};

	// Finalise on blur or Enter. Silently no-ops when the user didn't touch
	// the draft this session, so a focused-but-untouched input does not
	// overwrite an external state change (e.g. undo while focused).
	const completeDraft = () => {
		if ( ! hasUserEditedDraftRef.current ) {
			return;
		}

		commitValue( draftRef.current, {
			clampToBounds: true,
			updateDraft: true,
		} );
	};

	const onFocus = () => {
		initialValueRef.current = bounds.value;
		lastCommittedDraftValueRef.current = null;
		hasUserEditedDraftRef.current = false;
		sessionEndedRef.current = false;
		wasCancelledRef.current = false;
		setFocused( true );
		draftRef.current = String( bounds.value );
		setDraft( String( bounds.value ) );
		onSessionStart?.();
	};

	const onChange = ( nextValue: string | undefined ) => {
		if ( wasCancelledRef.current ) {
			return;
		}
		const nextDraft = nextValue ?? '';
		if ( nextDraft !== draftRef.current ) {
			hasUserEditedDraftRef.current = true;
		}
		draftRef.current = nextDraft;
		setDraft( nextDraft );
		if ( commitOnChange ) {
			commitValue( nextDraft );
		} else {
			previewValue( nextDraft );
		}
	};

	const onBlur = () => {
		setFocused( false );
		const shouldSkipBlurCommit = skipBlurCommitRef.current;
		if ( ! shouldSkipBlurCommit ) {
			completeDraft();
			if ( ! commitOnChange ) {
				onPreview?.( null );
			}
		}
		skipBlurCommitRef.current = false;
		endSession();
	};

	const onKeyDown = ( event: React.KeyboardEvent< HTMLInputElement > ) => {
		if ( event.key === 'Enter' ) {
			event.preventDefault();
			skipBlurCommitRef.current = true;
			setFocused( false );
			completeDraft();
			if ( ! commitOnChange ) {
				onPreview?.( null );
			}
			endSession();
			event.currentTarget.blur();
		} else if ( event.key === 'Escape' ) {
			event.preventDefault();
			// Escape cancels this field's draft. Left to bubble, the same
			// key press would also ask the editor to close.
			event.stopPropagation();
			wasCancelledRef.current = true;
			skipBlurCommitRef.current = true;
			setFocused( false );
			if ( lastCommittedDraftValueRef.current !== null ) {
				onCommit( initialValueRef.current );
				lastCommittedDraftValueRef.current = null;
			}
			if ( ! commitOnChange ) {
				onPreview?.( null );
			}
			endSession();
			event.currentTarget.blur();
		}
	};

	return {
		value: focused ? draft : String( bounds.value ),
		// Always expose bounds. `getInputBounds` reports the actual commit
		// range even when the current value temporarily exceeds it (e.g.
		// transient post-rotation state), so the NumberControl's spinner and
		// keyboard arrows can't push the value out of range.
		min: bounds.min,
		max: bounds.max,
		onFocus,
		onBlur,
		onChange,
		onKeyDown,
	};
}
