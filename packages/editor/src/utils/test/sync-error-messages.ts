import { describe, expect, it } from 'vitest';
import type { ConnectionError } from '@wordpress/core-data';
import { getSyncErrorMessages } from '../sync-error-messages';

const syncError = ( code: string ) =>
	( { code: code as ConnectionError[ 'code' ] } ) as ConnectionError;

describe( 'getSyncErrorMessages', () => {
	it.each( [
		'authentication-failed',
		'connection-expired',
		'connection-limit-exceeded',
		'document-size-limit-exceeded',
		'protocol-mismatch',
		'unknown-error',
	] )( 'should return title and description for "%s"', ( code ) => {
		const result = getSyncErrorMessages( syncError( code ) );
		expect( result ).toEqual(
			expect.objectContaining( {
				title: expect.any( String ),
				description: expect.any( String ),
			} )
		);
	} );

	it( 'should fall back to unknown-error for unrecognized codes', () => {
		const result = getSyncErrorMessages( syncError( 'some-new-error' ) );
		const unknownResult = getSyncErrorMessages(
			syncError( 'unknown-error' )
		);
		expect( result ).toBe( unknownResult );
	} );

	it( 'should fall back to unknown-error when error is undefined', () => {
		const result = getSyncErrorMessages( undefined );
		const unknownResult = getSyncErrorMessages(
			syncError( 'unknown-error' )
		);
		expect( result ).toBe( unknownResult );
	} );
} );
