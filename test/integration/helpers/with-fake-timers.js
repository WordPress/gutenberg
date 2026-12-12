/**
 * Set up fake timers for executing a function and restores them afterwards.
 *
 * @param {Function} fn Function to trigger.
 *
 * @return {*} The result of the function call.
 */
export async function withFakeTimers( fn ) {
	const timers = globalThis.wpVitest?.timers ?? globalThis.wpJest;
	const usingFakeTimers = globalThis.wpVitest
		? timers.isFakeTimers()
		: timers.isMockFunction( setTimeout );

	// Portions of the React Native Animation API rely upon these APIs. However,
	// fake timers may mutate these globals, which breaks the Animated API. We
	// preserve the original implementations to restore them later.
	const requestAnimationFrameCopy = globalThis.requestAnimationFrame;
	const cancelAnimationFrameCopy = globalThis.cancelAnimationFrame;

	if ( ! usingFakeTimers ) {
		if ( globalThis.wpVitest ) {
			// jsdom runs animation frames on a single Node `setInterval`, which
			// it recreates only once idle. Created on the fake clock, it would
			// be dropped with it and no later frame in the file would run.
			timers.useFakeTimers( {
				toNotFake: [ 'setInterval', 'clearInterval' ],
			} );
		} else {
			timers.useFakeTimers( { legacyFakeTimers: true } );
		}
	}

	const result = await fn();

	if ( ! usingFakeTimers ) {
		timers.useRealTimers();

		globalThis.requestAnimationFrame = requestAnimationFrameCopy;
		globalThis.cancelAnimationFrame = cancelAnimationFrameCopy;
	}
	return result;
}
