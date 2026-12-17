import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { areGlobalStylesEqual } from '@wordpress/global-styles-engine';
import type { GlobalStylesConfig } from '@wordpress/global-styles-engine';
import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import { unlock } from '../../lock-unlock';

const { cleanEmptyObject } = unlock( blockEditorPrivateApis );

// A commit that takes longer than this makes the next ones wait for a pause.
const SLOW_COMMIT_MS = 50;
// Delay between commits while they are fast, roughly one frame.
const LIVE_DELAY_MS = 16;
// How long to wait for a pause in the changes while commits are slow.
const PAUSE_DELAY_MS = 150;

// The store drops empty objects when it saves an edit, so ignore them here.
function isSameConfig( a: GlobalStylesConfig, b: GlobalStylesConfig ) {
	return areGlobalStylesEqual(
		cleanEmptyObject( a ) ?? {},
		cleanEmptyObject( b ) ?? {}
	);
}

/**
 * Holds changes to the global styles config in local state, and passes them on
 * to the store separately.
 *
 * Updating the store re-renders the canvas, which can be slow for complex
 * templates. Controls that read the local value don't have to wait for it.
 * While store updates are fast they follow each change. When they are slow they
 * wait for a pause, or for the interaction to end.
 *
 * @param storedConfig    The config in the store.
 * @param setStoredConfig Updates the config in the store.
 * @return The config to show in the controls, and a function to change it.
 */
export function useBufferedConfig(
	storedConfig: GlobalStylesConfig,
	setStoredConfig: ( config: GlobalStylesConfig ) => void
) {
	const [ draft, setDraft ] = useState< GlobalStylesConfig | null >( null );
	const pendingRef = useRef< GlobalStylesConfig | null >( null );
	const lastCommittedRef = useRef< GlobalStylesConfig | null >( null );
	const storedConfigRef = useRef( storedConfig );
	const setStoredConfigRef = useRef( setStoredConfig );
	const timeoutRef = useRef< ReturnType< typeof setTimeout > >( undefined );
	const isSlowRef = useRef( false );

	useLayoutEffect( () => {
		setStoredConfigRef.current = setStoredConfig;
	}, [ setStoredConfig ] );

	const flush = useCallback( () => {
		clearTimeout( timeoutRef.current );
		timeoutRef.current = undefined;

		const config = pendingRef.current;
		if ( ! config ) {
			return;
		}
		pendingRef.current = null;
		lastCommittedRef.current = config;

		const start = performance.now();
		setStoredConfigRef.current( config );
		setDraft( null );

		// A timeout set in an animation frame runs after the frame is painted,
		// so this includes rendering the canvas.
		window.requestAnimationFrame( () => {
			setTimeout( () => {
				isSlowRef.current = performance.now() - start > SLOW_COMMIT_MS;
			} );
		} );
	}, [] );

	const onChange = useCallback(
		( config: GlobalStylesConfig ) => {
			pendingRef.current = config;
			setDraft( config );

			if ( isSlowRef.current ) {
				// Start the wait again on each change.
				clearTimeout( timeoutRef.current );
				timeoutRef.current = setTimeout( flush, PAUSE_DELAY_MS );
			} else if ( timeoutRef.current === undefined ) {
				timeoutRef.current = setTimeout( flush, LIVE_DELAY_MS );
			}
		},
		[ flush ]
	);

	// Discard the draft if something else changes the stored config, such as
	// undo or a reset.
	useLayoutEffect( () => {
		const previousConfig = storedConfigRef.current;
		storedConfigRef.current = storedConfig;

		if (
			! pendingRef.current ||
			previousConfig === storedConfig ||
			// Saving can return the same config as a new object.
			isSameConfig( previousConfig, storedConfig ) ||
			// The change is our own, and a newer one is already pending.
			( lastCommittedRef.current &&
				isSameConfig( lastCommittedRef.current, storedConfig ) )
		) {
			return;
		}

		clearTimeout( timeoutRef.current );
		timeoutRef.current = undefined;
		pendingRef.current = null;
		setDraft( null );
	}, [ storedConfig ] );

	// Update the store before anything that might read it, such as the save and
	// undo shortcuts or a click on the Save button.
	const hasDraft = draft !== null;
	useEffect( () => {
		if ( ! hasDraft ) {
			return;
		}

		const onKeyDown = ( event: KeyboardEvent ) => {
			if ( event.ctrlKey || event.metaKey ) {
				flush();
			}
		};

		const events = [
			'pointerdown',
			'pointerup',
			'pointercancel',
			'focusout',
		];
		events.forEach( ( name ) =>
			document.addEventListener( name, flush, true )
		);
		document.addEventListener( 'keydown', onKeyDown, true );

		return () => {
			events.forEach( ( name ) =>
				document.removeEventListener( name, flush, true )
			);
			document.removeEventListener( 'keydown', onKeyDown, true );
		};
	}, [ hasDraft, flush ] );

	// Keep the last change when the sidebar closes.
	useEffect( () => flush, [ flush ] );

	return [ draft ?? storedConfig, onChange ] as const;
}
