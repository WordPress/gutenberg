import { useCallback, useEffect, useRef } from '@wordpress/element';
import { useDispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { __ } from '@wordpress/i18n';
import { SUGGESTION_SAVE_FAILED_NOTICE_ID } from './use-suggestion-submission';

/**
 * How long to wait before asking again for a note the server could not be
 * reached for, unless the browser reports the connection back sooner.
 */
const NOTE_RETRY_DELAY_MS = 5000;

/**
 * Whether a failed request never reached the server, so the same request can
 * succeed later. One the server answered with an error would be answered the
 * same way again.
 *
 * @param error The rejection.
 * @return True for a connection failure.
 */
function isConnectionError( error: any ): boolean {
	return error?.code === 'offline_error' || error?.code === 'fetch_error';
}

/**
 * Wait for the connection to come back, or for the retry delay.
 *
 * @return Resolves when it is worth asking again.
 */
function untilWorthRetrying(): Promise< void > {
	return new Promise( ( resolve ) => {
		const done = () => {
			clearTimeout( timer );
			window.removeEventListener( 'online', done );
			resolve();
		};
		const timer = setTimeout( done, NOTE_RETRY_DELAY_MS );
		window.addEventListener( 'online', done );
	} );
}

/**
 * Opens the note for an edit that is not in the content yet.
 *
 * When the server cannot be reached the edit exists nowhere else, so the note
 * is asked for again until the connection is back (#87283). One notice says
 * so, where each edit used to fail on its own and raise another.
 *
 * @return Function taking a request for the note, and whether the edit still
 *         has a place to go. Rejects with the request's error when it does not,
 *         or when the server refused.
 */
export default function useNoteRetry() {
	const { createNotice, removeNotice } = useDispatch( noticesStore );
	// Stops a retry from outliving the editor.
	const isMountedRef = useRef( true );
	useEffect( () => {
		isMountedRef.current = true;
		return () => {
			isMountedRef.current = false;
		};
	}, [] );

	return useCallback(
		async < T >(
			request: () => Promise< T >,
			isWanted: () => boolean
		): Promise< T > => {
			let retried = false;
			for (;;) {
				try {
					const result = await request();
					if ( retried ) {
						removeNotice( SUGGESTION_SAVE_FAILED_NOTICE_ID );
					}
					return result;
				} catch ( error ) {
					if ( ! isConnectionError( error ) || ! isWanted() ) {
						throw error;
					}
					retried = true;
					createNotice(
						'warning',
						__(
							'You’re offline. Your suggestion will be added when you reconnect.'
						),
						{
							id: SUGGESTION_SAVE_FAILED_NOTICE_ID,
							type: 'snackbar',
							explicitDismiss: true,
						}
					);
					await untilWorthRetrying();
					if ( ! isMountedRef.current || ! isWanted() ) {
						removeNotice( SUGGESTION_SAVE_FAILED_NOTICE_ID );
						throw error;
					}
				}
			}
		},
		[ createNotice, removeNotice ]
	);
}
