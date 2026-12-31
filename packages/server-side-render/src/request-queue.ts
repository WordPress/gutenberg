/**
 * The most block renders that run at once. Editing a post with many
 * server-rendered blocks would otherwise send one request per block at the
 * same time, which servers with few PHP workers answer with 503 errors.
 * Six matches the connections a browser opens per host over HTTP/1.1, so the
 * limit adds little wait where the browser would queue the requests anyway.
 */
export const MAX_CONCURRENT_REQUESTS = 6;

function createAbortError(): Error {
	const error = new Error( 'The request was aborted.' );
	error.name = 'AbortError';
	return error;
}

/**
 * Creates a queue that runs at most `maxConcurrent` tasks at once.
 *
 * @param maxConcurrent The most tasks that run at the same time.
 *
 * @return A function that adds a task to the queue. It returns a promise that
 *         settles with the task's result. If `signal` aborts while the task is
 *         still waiting, the task never runs and the promise rejects with an
 *         `AbortError`.
 */
export function createRequestQueue( maxConcurrent: number ) {
	let active = 0;
	const waiting: Array< () => void > = [];

	function release() {
		active--;
		waiting.shift()?.();
	}

	return function enqueue< T >(
		task: () => Promise< T >,
		signal?: AbortSignal
	): Promise< T > {
		if ( signal?.aborted ) {
			return Promise.reject( createAbortError() );
		}

		return new Promise< T >( ( resolve, reject ) => {
			function onAbort() {
				const index = waiting.indexOf( start );
				if ( index !== -1 ) {
					waiting.splice( index, 1 );
					reject( createAbortError() );
				}
			}

			function start() {
				signal?.removeEventListener( 'abort', onAbort );
				active++;
				let promise: Promise< T >;
				try {
					promise = task();
				} catch ( error ) {
					promise = Promise.reject( error );
				}
				promise.then( resolve, reject ).finally( release );
			}

			if ( active < maxConcurrent ) {
				start();
				return;
			}

			waiting.push( start );
			signal?.addEventListener( 'abort', onAbort );
		} );
	};
}

/**
 * The queue shared by every server-rendered block in the editor.
 */
export const enqueueRequest = createRequestQueue( MAX_CONCURRENT_REQUESTS );
