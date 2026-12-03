import { createElement, useEffect, useRef, useState } from '@wordpress/element';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as editorStore } from '../../store';
import AutosaveRetry from '../autosave-retry';

/**
 * Calls `callback` every `intervalInSeconds`. The latest `callback` is always
 * invoked without resetting the timer.
 *
 * @param callback          Function to call on each tick.
 * @param intervalInSeconds Seconds between ticks.
 */
function useInterval( callback: () => void, intervalInSeconds?: number ) {
	const callbackRef = useRef( callback );

	useEffect( () => {
		callbackRef.current = callback;
	}, [ callback ] );

	useEffect( () => {
		// Interval can be undefined before editor settings are populated.
		if ( ! intervalInSeconds ) {
			return;
		}

		const id = setInterval(
			() => callbackRef.current(),
			intervalInSeconds * 1000
		);
		return () => clearInterval( id );
	}, [ intervalInSeconds ] );
}

/**
 * Autosaves through a custom `autosave` function, checking the post every
 * interval.
 *
 * @param props          The component props.
 * @param props.interval Time in seconds between checks.
 * @param props.autosave Function to call when changes need to be saved.
 */
function IntervalAutosaveMonitor( {
	interval,
	autosave,
}: {
	interval?: number;
	autosave: () => void;
} ) {
	const { getReferenceByDistinctEdits } = useSelect( coreStore );
	const { isEditedPostDirty, isEditedPostAutosaveable, isAutosavingPost } =
		useSelect( editorStore );

	// Reference of the edits last considered for autosaving. Mutable state that
	// must not trigger a re-render, hence a ref.
	const lastEditsReferenceRef = useRef< unknown >( undefined );

	useInterval( () => {
		// The post can't be autosaved yet (e.g. its existing autosave is still
		// loading). Keep any pending edits and try again on the next tick.
		if ( ! isEditedPostAutosaveable() ) {
			return;
		}

		const editsReference = getReferenceByDistinctEdits();
		const hasNewEdits = editsReference !== lastEditsReferenceRef.current;
		if ( hasNewEdits && isEditedPostDirty() && ! isAutosavingPost() ) {
			// Only consume the edits reference when we autosave,
			// so edits made during an in-flight autosave aren't skipped.
			lastEditsReferenceRef.current = editsReference;
			autosave();
		}
	}, interval );

	return null;
}

/**
 * Autosaves to the server once `interval` seconds have passed while an
 * autosave is needed, and counts down to it in the autosave failure notice.
 *
 * @param {Object} props          The component props.
 * @param {number} props.interval Time in seconds between autosaves.
 */
function ScheduledAutosaveMonitor( { interval }: { interval?: number } ) {
	const { autosave } = useDispatch( editorStore );
	const [ nextAutosaveTime, setNextAutosaveTime ] = useState< number | null >(
		null
	);
	const { getReferenceByDistinctEdits } = useSelect( coreStore );

	// Reference of the edits last sent in an autosave.
	const lastEditsReferenceRef = useRef< unknown >( undefined );

	const { isSaving, needsAutosave } = useSelect( ( select ) => {
		const {
			isEditedPostDirty,
			isEditedPostAutosaveable,
			isSavingPost,
			didPostSaveRequestFail,
		} = select( editorStore );
		return {
			isSaving: isSavingPost(),
			needsAutosave:
				isEditedPostDirty() &&
				isEditedPostAutosaveable() &&
				( select( coreStore ).getReferenceByDistinctEdits() !==
					lastEditsReferenceRef.current ||
					didPostSaveRequestFail() ),
		};
	}, [] );

	useEffect( () => {
		if ( isSaving || ! needsAutosave || ! interval ) {
			return;
		}
		setNextAutosaveTime( Date.now() + interval * 1000 );
		const timeout = setTimeout( () => {
			autosave();
			lastEditsReferenceRef.current = getReferenceByDistinctEdits();
		}, interval * 1000 );
		return () => {
			clearTimeout( timeout );
			setNextAutosaveTime( null );
		};
	}, [
		isSaving,
		needsAutosave,
		interval,
		autosave,
		getReferenceByDistinctEdits,
	] );

	return createElement( AutosaveRetry, { nextAutosaveTime } );
}

/**
 * Monitors the changes made to the edited post and triggers autosave if necessary.
 *
 * The post is autosaved every `interval` seconds while there is something new to save.
 * A failed autosave to the server is retried every `interval` seconds.
 *
 * @param props          The component props.
 * @param props.interval Time in seconds between checks. Defaults to the editor's
 *                       `autosaveInterval` setting.
 * @param props.autosave Function to call when changes need to be saved. Defaults to the
 *                       editor store's `autosave` action.
 *
 * @example
 * ```jsx
 * <AutosaveMonitor interval={ 30 } />
 * ```
 */
export default function AutosaveMonitor( {
	interval,
	autosave,
}: {
	interval?: number;
	autosave?: () => void;
} ) {
	const autosaveInterval = useSelect(
		( select ) => {
			if ( interval !== undefined ) {
				return interval;
			}

			return select( editorStore ).getEditorSettings().autosaveInterval;
		},
		[ interval ]
	);

	if ( autosave ) {
		return createElement( IntervalAutosaveMonitor, {
			interval: autosaveInterval,
			autosave,
		} );
	}

	return createElement( ScheduledAutosaveMonitor, {
		interval: autosaveInterval,
	} );
}
