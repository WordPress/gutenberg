/**
 * Saving many notes at once.
 *
 * `saveEntityRecord` updates the store several times for each record and
 * reads the post's list of notes again after each, so saving hundreds that
 * way renders every note hundreds of times. Here the notes go to the REST
 * batch endpoint, which runs each request with its own permission check, and
 * nothing is loaded: the caller loads the records in one update.
 */
import apiFetch from '@wordpress/api-fetch';
import type { WriteResult } from './decision-batch';

/** Notes in one request, the most the batch endpoint takes by default. */
export const NOTES_PER_REQUEST = 25;

/** Requests sent at the same time. */
export const MAX_REQUESTS = 5;

/**
 * Answers that say the server does not batch these notes: a lower limit on
 * the size of a batch, a comments route that does not allow it, or no batch
 * endpoint. The notes are then saved one by one.
 */
const NOT_BATCHED = [
	'rest_invalid_param',
	'rest_batch_not_allowed',
	'rest_no_route',
];

/**
 * Run tasks, a few at a time.
 *
 * @param items Items to run the task for.
 * @param task  The task. Must not reject.
 */
async function forEachLimited< Item >(
	items: Item[],
	task: ( item: Item ) => Promise< void >
) {
	const queue = [ ...items ];
	const worker = async () => {
		while ( queue.length ) {
			await task( queue.shift()! );
		}
	};
	await Promise.all( Array.from( { length: MAX_REQUESTS }, worker ) );
}

/**
 * Save changes to many notes. A few are saved next to each other, which takes
 * no longer than saving one.
 *
 * Of many, the last goes through `save`, after the others: that tells
 * collaborators to read the notes again, and does so here too, once.
 *
 * @param notes          The fields to save, with the `id` of each note.
 * @param options        Options.
 * @param options.save   Saves one note through core-data.
 * @param options.pathOf The REST path of a note.
 * @return A saved record or an error for each note, in the same order.
 */
export async function saveNotes(
	notes: Array< { id: number | string; [ field: string ]: any } >,
	{
		save,
		pathOf,
	}: {
		save: ( note: any ) => Promise< any >;
		pathOf: ( id: number | string ) => string;
	}
): Promise< WriteResult[] > {
	const results: WriteResult[] = [];
	const saveOne = async ( index: number ) => {
		try {
			results[ index ] = { record: await save( notes[ index ] ) };
		} catch ( error ) {
			results[ index ] = { error };
		}
	};
	if ( notes.length <= MAX_REQUESTS ) {
		await Promise.all( notes.map( ( _note, index ) => saveOne( index ) ) );
		return results;
	}
	const last = notes.length - 1;
	const chunks: number[][] = [];
	for ( let index = 0; index < last; index++ ) {
		if ( index % NOTES_PER_REQUEST === 0 ) {
			chunks.push( [] );
		}
		chunks.at( -1 )!.push( index );
	}

	const oneByOne: number[] = [];
	await forEachLimited( chunks, async ( chunk ) => {
		let responses: Array< { status: number; body: any } > = [];
		let failure: any;
		try {
			( { responses } = await apiFetch< {
				responses: typeof responses;
			} >( {
				path: '/batch/v1',
				method: 'POST',
				data: {
					requests: chunk.map( ( index ) => {
						const { id, ...body } = notes[ index ];
						return {
							method: 'PUT',
							path: pathOf( id ),
							body,
						};
					} ),
				},
			} ) );
		} catch ( error ) {
			failure = error;
		}
		chunk.forEach( ( index, position ) => {
			const response = responses[ position ];
			if ( response?.status >= 200 && response.status < 300 ) {
				results[ index ] = { record: response.body };
				return;
			}
			const error = failure ?? response?.body ?? {};
			if ( NOT_BATCHED.includes( error.code ) ) {
				oneByOne.push( index );
			} else {
				results[ index ] = { error };
			}
		} );
	} );
	await forEachLimited( oneByOne, saveOne );
	await saveOne( last );
	return results;
}
