import { describe, expect, it } from 'vitest';
import { getErrorMessage, getIncompleteUploadMessage } from '../error-messages';
import { ErrorCode } from '../upload-error';

describe( 'getErrorMessage', () => {
	it( 'should return a dedicated message for every known error code', () => {
		for ( const code of Object.values( ErrorCode ) ) {
			const message = getErrorMessage( code, 'photo.jpg' );

			expect( message.title ).toBeTruthy();
			expect( message.description ).toBeTruthy();
		}
	} );

	it( 'should interpolate the file name into the description', () => {
		const message = getErrorMessage(
			ErrorCode.SIZE_ABOVE_LIMIT,
			'photo.jpg'
		);

		expect( message.title ).toBe( 'File too large' );
		expect( message.description ).toContain( 'photo.jpg' );
		expect( message.action ).toBeTruthy();
	} );

	it( 'should return distinct messages for different codes', () => {
		const empty = getErrorMessage( ErrorCode.EMPTY_FILE, 'photo.jpg' );
		const heic = getErrorMessage(
			ErrorCode.HEIC_DECODE_ERROR,
			'photo.jpg'
		);

		expect( empty.title ).not.toBe( heic.title );
	} );

	it( 'should fall back to the generic message for an unknown code', () => {
		const fallback = getErrorMessage( 'SOME_UNKNOWN_CODE', 'photo.jpg' );
		const general = getErrorMessage( ErrorCode.GENERAL, 'photo.jpg' );

		expect( fallback ).toEqual( general );
		expect( fallback.description ).toContain( 'photo.jpg' );
	} );
} );

describe( 'getIncompleteUploadMessage', () => {
	it( 'should explain that the site is out of storage space', () => {
		expect(
			getIncompleteUploadMessage(
				ErrorCode.STORAGE_LIMIT_REACHED,
				'photo.jpg'
			)
		).toBe(
			'"photo.jpg" was uploaded, but some of the image sizes could not be saved because this site is out of storage space.'
		);
	} );

	it( 'should explain that the sizes are above the upload limit', () => {
		expect(
			getIncompleteUploadMessage(
				ErrorCode.SIZE_ABOVE_LIMIT,
				'photo.jpg'
			)
		).toBe(
			'"photo.jpg" was uploaded, but some of the image sizes could not be saved because they are larger than this site’s upload limit.'
		);
	} );

	it( 'should fall back to a generic message for another code', () => {
		expect(
			getIncompleteUploadMessage( ErrorCode.GENERAL, 'photo.jpg' )
		).toBe(
			'"photo.jpg" was uploaded, but some of the image sizes could not be saved.'
		);
	} );
} );
