import { describe, expect, it } from 'vitest';
import { createServer } from '..';

describe( 'createServer', () => {
	it( 'advertises that its list of tools does not change', () => {
		const { server } = createServer();

		expect( server.getCapabilities().tools ).toEqual( {
			listChanged: false,
		} );
	} );
} );
