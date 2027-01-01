/**
 * A unit of work run by the upload queue. It is called with a `release`
 * callback, which it must call once its work has settled to free its slot for
 * the next task in the queue. A task that throws must release its slot first.
 */
export type UploadQueueTask = ( release: () => void ) => void;

/**
 * Creates a queue that runs tasks in the order they were added, with at most
 * `limit` of them in flight at once.
 *
 * A task added while a slot is free starts right away, during the call that
 * adds it. A task waiting for a slot starts in a microtask after a slot is
 * released, so it does not start in the middle of the code that released the
 * slot, such as another upload's callbacks. The exception is code that adds a
 * task itself after releasing a slot: adding a task starts the waiting tasks
 * that fit, in order, right away. Calling a task's `release` more than once
 * has no effect.
 *
 * With `maxHoldTime` set, a task that has not released its slot after that
 * long loses it: the task itself carries on, but it no longer counts towards
 * the limit, so the next task starts. This keeps a task that never settles
 * from holding up the queue for good, at the cost of more than `limit` tasks
 * in flight while tasks outlast the hold time.
 *
 * @param limit       Maximum number of tasks in flight at once.
 * @param maxHoldTime Longest a task can hold its slot, in milliseconds. Without
 *                    it, a slot is held until the task releases it.
 *
 * @return Adds a task to the queue, starting it right away if a slot is free.
 */
export function createUploadQueue(
	limit: number,
	maxHoldTime?: number
): ( task: UploadQueueTask ) => void {
	let activeCount = 0;
	let isDraining = false;
	let isDrainScheduled = false;
	const pendingTasks: UploadQueueTask[] = [];

	function scheduleDrain() {
		if ( isDrainScheduled ) {
			return;
		}
		isDrainScheduled = true;
		queueMicrotask( () => {
			isDrainScheduled = false;
			drain();
		} );
	}

	function drain() {
		// A task can add another task while it is being started, for example
		// from a callback it runs synchronously. The loop below then picks the
		// new task up, which keeps the queue in order and the stack flat.
		if ( isDraining ) {
			return;
		}
		isDraining = true;
		const errors: unknown[] = [];
		try {
			while ( activeCount < limit ) {
				const task = pendingTasks.shift();
				if ( ! task ) {
					break;
				}
				let isReleased = false;
				let holdTimer: ReturnType< typeof setTimeout > | undefined;
				const release = () => {
					if ( isReleased ) {
						return;
					}
					isReleased = true;
					clearTimeout( holdTimer );
					activeCount--;
					scheduleDrain();
				};
				activeCount++;
				try {
					task( release );
				} catch ( error ) {
					// Keep starting the tasks behind it, so that one task's
					// error cannot stall the queue.
					errors.push( error );
				}
				// Set after the task has started, so that it also covers a
				// task that threw without releasing its slot.
				if ( ! isReleased && maxHoldTime !== undefined ) {
					holdTimer = setTimeout( release, maxHoldTime );
				}
			}
		} finally {
			isDraining = false;
		}
		if ( errors.length ) {
			throw errors[ 0 ];
		}
	}

	return function enqueue( task: UploadQueueTask ) {
		pendingTasks.push( task );
		drain();
	};
}
