import { describe, expect, it } from 'vitest';
import {
	getDecisionApi,
	rank,
	readChoice,
	readResponse,
} from '../decision-api.ts';

describe( 'getDecisionApi', () => {
	it( 'needs the URL, the key, and the model', () => {
		const env = {
			DECISION_API_URL: 'https://example.com',
			DECISION_API_KEY: 'key',
			DECISION_MODEL: 'jev',
		};

		expect( getDecisionApi( env ) ).toEqual( {
			url: 'https://example.com',
			apiKey: 'key',
			model: 'jev',
		} );
		expect(
			getDecisionApi( { ...env, DECISION_API_KEY: '' } )
		).toBeUndefined();
	} );
} );

describe( 'readResponse', () => {
	const RESPONSE = {
		answers: { token: { type: 'choice', choice: 'a' } },
		usage: { input_tokens: 10 },
	};

	it( 'reads a response with or without a Cloudflare envelope', () => {
		expect( readResponse( RESPONSE ) ).toEqual( RESPONSE );
		expect( readResponse( { success: true, result: RESPONSE } ) ).toEqual(
			RESPONSE
		);
	} );

	it( 'fails when the Cloudflare envelope reports a failure', () => {
		expect( () =>
			readResponse( { success: false, errors: [ 'quota' ] } )
		).toThrow( 'The decision API failed: ["quota"]' );
	} );
} );

describe( 'readChoice', () => {
	it( 'fails on an answer without a choice and probabilities', () => {
		expect( () =>
			readChoice( 'token', { type: 'noul', noul: 1 } )
		).toThrow( 'Unexpected answer for "token"' );
	} );
} );

describe( 'rank', () => {
	it( 'lists the most likely options first', () => {
		expect(
			rank(
				{ choice: 'b', probabilities: { a: 0.2, b: 0.7, c: 0.1 } },
				2
			)
		).toEqual( [
			[ 'b', 0.7 ],
			[ 'a', 0.2 ],
		] );
	} );
} );
