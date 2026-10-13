import { beforeEach, describe, expect, it, vi } from 'vitest';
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

function file( name: string ) {
	return new window.File( [ 'x' ], name, { type: 'image/png' } );
}

describe( 'mediaUpload', () => {
	beforeEach( () => {
		reset();
		vi.mocked( uploadMedia ).mockClear();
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

	it( 'uses the opt-in batch callback when available', () => {
		const onFileChange = vi.fn();
		const onFilesChange = vi.fn();
		mediaUpload( {
			filesList: [ file( 'a.png' ), file( 'b.png' ) ],
			onFileChange,
			onFilesChange,
		} );

		const { onFileChange: reportFiles } = uploadMedia.mock.calls[ 0 ][ 0 ];
		const attachments = [
			{ id: 1, url: 'https://example.com/a.png' },
			{ id: 2, url: 'https://example.com/b.png' },
		];
		reportFiles( attachments );

		expect( onFilesChange ).toHaveBeenCalledWith( attachments );
		expect( onFileChange ).not.toHaveBeenCalled();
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
} );
