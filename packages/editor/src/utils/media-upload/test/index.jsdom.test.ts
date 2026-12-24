import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { select, dispatch } from '@wordpress/data';
import { uploadMedia } from '@wordpress/media-utils';
import mediaUpload from '../';
import {
	addFiles,
	getState,
	reset,
} from '../../../components/upload-progress-snackbar/tracker';

vi.mock( import( '@wordpress/media-utils' ), () => ( {
	uploadMedia: vi.fn(),
} ) );

// The module under test only reaches the stores through `select`/`dispatch`,
// so they stand in for the whole data layer here - importing the real editor
// store pulls in most of the editor.
vi.mock( import( '@wordpress/data' ), () => ( {
	select: vi.fn(),
	dispatch: vi.fn(),
} ) );
vi.mock(
	import( '@wordpress/core-data' ),
	() =>
		( {
			store: 'core',
		} ) as unknown as typeof import( '@wordpress/core-data' )
);
vi.mock(
	import( '../../../store' ),
	() =>
		( {
			store: 'core/editor',
		} ) as unknown as typeof import( '../../../store' )
);

type UploadArgs = Parameters< typeof uploadMedia >[ 0 ];

function file( name: string ) {
	return new window.File( [ 'x' ], name, { type: 'image/png' } );
}

/**
 * Returns the arguments of the nth `uploadMedia()` call, that is, of the nth
 * `mediaUpload()` call to start sending its files to the server.
 *
 * @param index Index of the call.
 * @return The arguments passed to `uploadMedia()`.
 */
function startedUpload( index: number ): UploadArgs {
	return vi.mocked( uploadMedia ).mock.calls[ index ][ 0 ];
}

/**
 * Finishes every file of a started upload successfully.
 *
 * @param upload Arguments passed to `uploadMedia()`.
 */
function finishUpload( upload: UploadArgs ) {
	upload.onFileChange?.(
		Array.from( upload.filesList ).map( ( _file, index ) => ( {
			id: index + 1,
		} ) )
	);
}

/**
 * Waits for the upload queue to start the calls waiting for a slot, which it
 * does in a microtask after a slot is freed.
 */
function waitForQueue() {
	return Promise.resolve();
}

describe( 'mediaUpload', () => {
	beforeEach( () => {
		reset();
		vi.mocked( uploadMedia ).mockReset();
		vi.mocked( select ).mockReturnValue( {
			getCurrentPost: () => ( { id: 1 } ),
			getEditorSettings: () => ( {} ),
		} as ReturnType< typeof select > );
		vi.mocked( dispatch ).mockReturnValue( {
			receiveEntityRecords: vi.fn(),
			lockPostSaving: vi.fn(),
			unlockPostSaving: vi.fn(),
			lockPostAutosaving: vi.fn(),
			unlockPostAutosaving: vi.fn(),
		} as ReturnType< typeof dispatch > );
	} );

	afterEach( async () => {
		// The upload queue lives as long as the module, so finish every upload
		// a test left running. Each one finished can start a waiting call,
		// which then shows up as a further `uploadMedia()` call to finish.
		await waitForQueue();
		for (
			let index = 0;
			index < vi.mocked( uploadMedia ).mock.calls.length;
			index++
		) {
			finishUpload( startedUpload( index ) );
			await waitForQueue();
		}
		// After the uploads have finished, so that a test using fake timers
		// has the slot timers of its uploads cleared first.
		vi.useRealTimers();
	} );

	it( 'uploads a batch when the caller takes more than one file', () => {
		mediaUpload( {
			filesList: [ file( 'a.png' ), file( 'b.png' ) ],
			multiple: true,
		} );

		expect( uploadMedia ).toHaveBeenCalled();
		expect( getState() ).toEqual(
			expect.objectContaining( { total: 2, completed: 0 } )
		);
	} );

	it( 'uploads a single file for a caller that only takes one', () => {
		mediaUpload( {
			filesList: [ file( 'a.png' ) ],
			multiple: false,
		} );

		expect( uploadMedia ).toHaveBeenCalled();
		expect( getState() ).toEqual(
			expect.objectContaining( { total: 1, completed: 0 } )
		);
	} );

	it( 'refuses a batch of more than one file for a caller that only takes one', () => {
		const onError = vi.fn();

		mediaUpload( {
			filesList: [ file( 'a.png' ), file( 'b.png' ), file( 'c.png' ) ],
			multiple: false,
			onError,
		} );

		expect( onError ).toHaveBeenCalledTimes( 1 );
		expect( onError ).toHaveBeenCalledWith(
			'Only one file can be used here.'
		);
		expect( uploadMedia ).not.toHaveBeenCalled();
	} );

	it( 'keeps a refused batch out of the upload progress tracker', () => {
		// `uploadMedia()` reports the refusal as a single error, so registering
		// the batch here would strand the rest of it as "uploading" forever -
		// and the tracker folds every later upload into that stuck session
		// (see gutenberg#82041).
		mediaUpload( {
			filesList: [ file( 'a.png' ), file( 'b.png' ), file( 'c.png' ) ],
			multiple: false,
		} );

		expect( getState() ).toBeNull();

		// The next upload therefore starts a session of its own.
		addFiles( [ 'later.png' ] );
		expect( getState() ).toEqual(
			expect.objectContaining( { total: 1, completed: 0 } )
		);
	} );

	it( 'calls onSuccess with uploaded attachments', () => {
		const onSuccess = vi.fn();

		mediaUpload( {
			filesList: [ file( 'a.png' ) ],
			isTransportOnly: true,
			onSuccess,
		} );

		const uploadArgs = vi.mocked( uploadMedia ).mock.calls[ 0 ][ 0 ];

		uploadArgs.onFileChange?.( [ { url: 'blob:a' } ] );
		expect( onSuccess ).not.toHaveBeenCalled();

		const uploaded = { id: 10, url: 'https://example.com/a.png' };
		uploadArgs.onFileChange?.( [ uploaded ] );
		expect( onSuccess ).toHaveBeenCalledTimes( 1 );
		expect( onSuccess ).toHaveBeenCalledWith( [ uploaded ] );
	} );

	it( 'waits for all files in a batch before calling onSuccess when no placeholders are emitted', () => {
		const onSuccess = vi.fn();

		mediaUpload( {
			filesList: [ file( 'a.png' ), file( 'b.png' ) ],
			onSuccess,
		} );

		const uploadArgs = vi.mocked( uploadMedia ).mock.calls[ 0 ][ 0 ];
		const uploadedA = { id: 10, url: 'https://example.com/a.png' };
		const uploadedB = { id: 11, url: 'https://example.com/b.png' };

		uploadArgs.onFileChange?.( [ uploadedA ] );
		expect( onSuccess ).not.toHaveBeenCalled();

		uploadArgs.onFileChange?.( [ uploadedA, uploadedB ] );
		expect( onSuccess ).toHaveBeenCalledTimes( 1 );
		expect( onSuccess ).toHaveBeenCalledWith( [ uploadedA, uploadedB ] );
	} );

	it( 'calls onSuccess once remaining files finish if another file in the batch fails', () => {
		const onSuccess = vi.fn();
		const onError = vi.fn();

		mediaUpload( {
			filesList: [ file( 'a.png' ), file( 'b.png' ) ],
			onSuccess,
			onError,
		} );

		const uploadArgs = vi.mocked( uploadMedia ).mock.calls[ 0 ][ 0 ];
		const uploadedA = { id: 10, url: 'https://example.com/a.png' };

		uploadArgs.onFileChange?.( [ uploadedA ] );
		expect( onSuccess ).not.toHaveBeenCalled();

		uploadArgs.onFileChange?.( [ uploadedA ] );
		uploadArgs.onError?.( new Error( 'Upload failed' ) );

		expect( onError ).toHaveBeenCalledWith( 'Upload failed' );
		expect( onSuccess ).toHaveBeenCalledTimes( 1 );
		expect( onSuccess ).toHaveBeenCalledWith( [ uploadedA ] );
	} );

	describe( 'upload limit', () => {
		it( 'sends at most two calls to the server at once', () => {
			mediaUpload( { filesList: [ file( 'a.png' ) ] } );
			mediaUpload( { filesList: [ file( 'b.png' ) ] } );
			mediaUpload( { filesList: [ file( 'c.png' ) ] } );

			expect( uploadMedia ).toHaveBeenCalledTimes( 2 );
		} );

		it( 'starts waiting calls in order as uploads finish', async () => {
			mediaUpload( { filesList: [ file( 'a.png' ) ] } );
			mediaUpload( { filesList: [ file( 'b.png' ) ] } );
			mediaUpload( { filesList: [ file( 'c.png' ) ] } );
			mediaUpload( { filesList: [ file( 'd.png' ) ] } );

			finishUpload( startedUpload( 1 ) );
			await waitForQueue();

			expect( uploadMedia ).toHaveBeenCalledTimes( 3 );
			expect( startedUpload( 2 ).filesList[ 0 ].name ).toBe( 'c.png' );

			finishUpload( startedUpload( 0 ) );
			await waitForQueue();

			expect( uploadMedia ).toHaveBeenCalledTimes( 4 );
			expect( startedUpload( 3 ).filesList[ 0 ].name ).toBe( 'd.png' );
		} );

		it( 'keeps later calls waiting until every file of a mixed batch has uploaded or failed', async () => {
			mediaUpload( {
				filesList: [
					file( 'a.png' ),
					file( 'b.png' ),
					file( 'c.png' ),
				],
			} );
			mediaUpload( { filesList: [ file( 'd.png' ) ] } );
			mediaUpload( { filesList: [ file( 'e.png' ) ] } );
			const batch = startedUpload( 0 );

			batch.onError?.( new Error( 'a.png failed' ) );
			batch.onFileChange?.( [ { id: 1 } ] );
			await waitForQueue();

			expect( uploadMedia ).toHaveBeenCalledTimes( 2 );

			batch.onFileChange?.( [ { id: 1 }, { id: 2 } ] );
			await waitForQueue();

			expect( uploadMedia ).toHaveBeenCalledTimes( 3 );
		} );

		it( 'does not count a file still showing its temporary blob URL as uploaded', async () => {
			mediaUpload( { filesList: [ file( 'a.png' ) ] } );
			mediaUpload( { filesList: [ file( 'b.png' ) ] } );
			mediaUpload( { filesList: [ file( 'c.png' ) ] } );

			startedUpload( 0 ).onFileChange?.( [ { url: 'blob:a' } ] );
			await waitForQueue();

			expect( uploadMedia ).toHaveBeenCalledTimes( 2 );
		} );

		it( 'frees the slot of a call whose files are all rejected before uploading', () => {
			vi.mocked( uploadMedia ).mockImplementationOnce( ( { onError } ) =>
				onError?.(
					new Error( 'Sorry, this file type is not supported.' )
				)
			);

			mediaUpload( { filesList: [ file( 'a.exr' ) ] } );
			mediaUpload( { filesList: [ file( 'b.png' ) ] } );
			mediaUpload( { filesList: [ file( 'c.png' ) ] } );

			expect( uploadMedia ).toHaveBeenCalledTimes( 3 );
		} );

		it( 'does not take a slot for a batch refused for a caller that only takes one file', () => {
			mediaUpload( {
				filesList: [ file( 'a.png' ), file( 'b.png' ) ],
				multiple: false,
			} );
			mediaUpload( { filesList: [ file( 'c.png' ) ] } );
			mediaUpload( { filesList: [ file( 'd.png' ) ] } );

			expect( uploadMedia ).toHaveBeenCalledTimes( 2 );
		} );

		it( 'does not limit transport calls from the upload-media queue', () => {
			mediaUpload( { filesList: [ file( 'a.png' ) ] } );
			mediaUpload( { filesList: [ file( 'b.png' ) ] } );
			mediaUpload( {
				filesList: [ file( 'c.png' ) ],
				isTransportOnly: true,
			} );
			mediaUpload( {
				filesList: [ file( 'd.png' ) ],
				isTransportOnly: true,
			} );

			expect( uploadMedia ).toHaveBeenCalledTimes( 4 );
		} );

		it( 'does not let transport calls take a slot', () => {
			mediaUpload( {
				filesList: [ file( 'a.png' ) ],
				isTransportOnly: true,
			} );
			mediaUpload( {
				filesList: [ file( 'b.png' ) ],
				isTransportOnly: true,
			} );
			mediaUpload( { filesList: [ file( 'c.png' ) ] } );
			mediaUpload( { filesList: [ file( 'd.png' ) ] } );

			expect( uploadMedia ).toHaveBeenCalledTimes( 4 );
		} );

		it( 'locks saving and shows progress for a call waiting for a slot', () => {
			const lockPostSaving = vi.fn();
			vi.mocked( dispatch ).mockReturnValue( {
				receiveEntityRecords: vi.fn(),
				lockPostSaving,
				unlockPostSaving: vi.fn(),
				lockPostAutosaving: vi.fn(),
				unlockPostAutosaving: vi.fn(),
			} as ReturnType< typeof dispatch > );

			mediaUpload( { filesList: [ file( 'a.png' ) ] } );
			mediaUpload( { filesList: [ file( 'b.png' ) ] } );
			mediaUpload( { filesList: [ file( 'c.png' ) ] } );

			expect( uploadMedia ).toHaveBeenCalledTimes( 2 );
			expect( lockPostSaving ).toHaveBeenCalledTimes( 3 );
			expect( getState() ).toEqual(
				expect.objectContaining( { total: 3, completed: 0 } )
			);
		} );

		it( 'starts a waiting call only after the callbacks of the call that freed its slot have run', async () => {
			const events: string[] = [];
			mediaUpload( {
				filesList: [ file( 'a.png' ) ],
				onFileChange: () => events.push( 'a.png finished' ),
			} );
			mediaUpload( { filesList: [ file( 'b.png' ) ] } );
			mediaUpload( { filesList: [ file( 'c.png' ) ] } );
			vi.mocked( uploadMedia ).mockImplementationOnce( () =>
				events.push( 'c.png started' )
			);

			finishUpload( startedUpload( 0 ) );
			await waitForQueue();

			expect( events ).toEqual( [ 'a.png finished', 'c.png started' ] );
		} );

		it( 'throws an upload error to the caller of a call that starts right away, and frees its slot', () => {
			vi.mocked( uploadMedia ).mockImplementationOnce( () => {
				throw new Error( 'Unexpected failure' );
			} );

			expect( () =>
				mediaUpload( { filesList: [ file( 'a.png' ) ] } )
			).toThrow( 'Unexpected failure' );

			mediaUpload( { filesList: [ file( 'b.png' ) ] } );
			mediaUpload( { filesList: [ file( 'c.png' ) ] } );

			expect( uploadMedia ).toHaveBeenCalledTimes( 3 );
		} );

		it( 'reports an error thrown by a call started from the queue through its own onError', async () => {
			const onError = vi.fn();
			const onWaitingCallError = vi.fn();
			mediaUpload( { filesList: [ file( 'a.png' ) ], onError } );
			mediaUpload( { filesList: [ file( 'b.png' ) ] } );
			mediaUpload( {
				filesList: [ file( 'c.png' ) ],
				onError: onWaitingCallError,
			} );
			mediaUpload( { filesList: [ file( 'd.png' ) ] } );
			vi.mocked( uploadMedia ).mockImplementationOnce( () => {
				throw new Error( 'Unexpected failure' );
			} );

			finishUpload( startedUpload( 0 ) );
			await waitForQueue();

			expect( onError ).not.toHaveBeenCalled();
			expect( onWaitingCallError ).toHaveBeenCalledWith(
				'Unexpected failure'
			);
			// The failed call frees its slot, so the next one starts.
			expect( uploadMedia ).toHaveBeenCalledTimes( 4 );
			expect( startedUpload( 3 ).filesList[ 0 ].name ).toBe( 'd.png' );
			expect( getState() ).toEqual(
				expect.objectContaining( { completed: 2 } )
			);
		} );

		it( 'unlocks saving for an upload that throws', () => {
			const unlockPostSaving = vi.fn();
			vi.mocked( dispatch ).mockReturnValue( {
				receiveEntityRecords: vi.fn(),
				lockPostSaving: vi.fn(),
				unlockPostSaving,
				lockPostAutosaving: vi.fn(),
				unlockPostAutosaving: vi.fn(),
			} as ReturnType< typeof dispatch > );
			vi.mocked( uploadMedia ).mockImplementationOnce( () => {
				throw new Error( 'Unexpected failure' );
			} );

			expect( () =>
				mediaUpload( { filesList: [ file( 'a.png' ) ] } )
			).toThrow( 'Unexpected failure' );
			expect( unlockPostSaving ).toHaveBeenCalled();
		} );

		it( 'frees the slot of a call whose onFileChange throws for a failed file', async () => {
			mediaUpload( {
				filesList: [ file( 'a.png' ) ],
				// Reads the uploaded file without checking that there is one.
				onFileChange: ( [ media ] ) => media.id,
			} );
			mediaUpload( { filesList: [ file( 'b.png' ) ] } );
			mediaUpload( { filesList: [ file( 'c.png' ) ] } );

			// `uploadMedia()` drops a failed file before it reports the error,
			// which it never gets to when this callback throws.
			expect( () => startedUpload( 0 ).onFileChange?.( [] ) ).toThrow();
			await waitForQueue();

			expect( uploadMedia ).toHaveBeenCalledTimes( 3 );
			expect( startedUpload( 2 ).filesList[ 0 ].name ).toBe( 'c.png' );
		} );

		describe( 'slot hold time', () => {
			const HOLD_TIME = 3 * 60 * 1000;

			beforeEach( () => {
				vi.useFakeTimers();
			} );

			it( 'starts waiting calls when the uploads ahead of them never finish', async () => {
				mediaUpload( { filesList: [ file( 'a.png' ) ] } );
				mediaUpload( { filesList: [ file( 'b.png' ) ] } );
				mediaUpload( { filesList: [ file( 'c.png' ) ] } );
				mediaUpload( { filesList: [ file( 'd.png' ) ] } );

				vi.advanceTimersByTime( HOLD_TIME - 1 );
				await waitForQueue();

				expect( uploadMedia ).toHaveBeenCalledTimes( 2 );

				vi.advanceTimersByTime( 1 );
				await waitForQueue();

				expect( uploadMedia ).toHaveBeenCalledTimes( 4 );
				expect( startedUpload( 2 ).filesList[ 0 ].name ).toBe(
					'c.png'
				);
				expect( startedUpload( 3 ).filesList[ 0 ].name ).toBe(
					'd.png'
				);
			} );

			it( 'does not start an extra call when an upload finishes after losing its slot', async () => {
				mediaUpload( { filesList: [ file( 'a.png' ) ] } );
				mediaUpload( { filesList: [ file( 'b.png' ) ] } );
				mediaUpload( { filesList: [ file( 'c.png' ) ] } );
				mediaUpload( { filesList: [ file( 'd.png' ) ] } );
				mediaUpload( { filesList: [ file( 'e.png' ) ] } );

				vi.advanceTimersByTime( HOLD_TIME );
				await waitForQueue();
				finishUpload( startedUpload( 0 ) );
				await waitForQueue();

				expect( uploadMedia ).toHaveBeenCalledTimes( 4 );

				finishUpload( startedUpload( 2 ) );
				await waitForQueue();

				expect( uploadMedia ).toHaveBeenCalledTimes( 5 );
				expect( startedUpload( 4 ).filesList[ 0 ].name ).toBe(
					'e.png'
				);
			} );

			it( 'keeps saving locked for an upload that lost its slot', async () => {
				const unlockPostSaving = vi.fn();
				vi.mocked( dispatch ).mockReturnValue( {
					receiveEntityRecords: vi.fn(),
					lockPostSaving: vi.fn(),
					unlockPostSaving,
					lockPostAutosaving: vi.fn(),
					unlockPostAutosaving: vi.fn(),
				} as ReturnType< typeof dispatch > );
				mediaUpload( { filesList: [ file( 'a.png' ) ] } );

				vi.advanceTimersByTime( HOLD_TIME );
				await waitForQueue();

				expect( unlockPostSaving ).not.toHaveBeenCalled();

				finishUpload( startedUpload( 0 ) );

				expect( unlockPostSaving ).toHaveBeenCalled();
			} );
		} );
	} );
} );
