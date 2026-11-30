import { describe, expect, it } from 'vitest';
import { ErrorCode, UploadError, hasErrorCode } from '../upload-error';

describe( 'UploadError', () => {
	it( 'holds error code and file name', () => {
		const file = new File( [], 'example.jpg', {
			lastModified: 1234567891,
			type: 'image/jpeg',
		} );

		const error = new UploadError( {
			code: 'some_error',
			message: 'An error occurred',
			file,
		} );

		expect( error ).toStrictEqual( expect.any( Error ) );
		expect( error.code ).toBe( 'some_error' );
		expect( error.message ).toBe( 'An error occurred' );
		expect( error.file ).toBe( file );
	} );
} );

describe( 'hasErrorCode', () => {
	it( 'matches an error with the given code', () => {
		expect(
			hasErrorCode(
				{ code: ErrorCode.SIZE_ABOVE_LIMIT },
				ErrorCode.SIZE_ABOVE_LIMIT
			)
		).toBe( true );
	} );

	it( 'rejects an error with a different code', () => {
		expect(
			hasErrorCode(
				{ code: ErrorCode.STORAGE_LIMIT_REACHED },
				ErrorCode.SIZE_ABOVE_LIMIT
			)
		).toBe( false );
	} );

	it( 'handles a missing error', () => {
		expect( hasErrorCode( null, ErrorCode.SIZE_ABOVE_LIMIT ) ).toBe(
			false
		);
		expect( hasErrorCode( undefined, ErrorCode.SIZE_ABOVE_LIMIT ) ).toBe(
			false
		);
	} );
} );
