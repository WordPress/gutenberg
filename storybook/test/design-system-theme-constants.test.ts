import { describe, expect, it } from 'vitest';
import {
	CONTRAST_LEVELS,
	normalizeContrast,
} from '../addons/design-system-theme/constants';

describe( 'design system theme constants', () => {
	it( 'keeps known contrast levels', () => {
		for ( const level of CONTRAST_LEVELS ) {
			expect( normalizeContrast( level ) ).toBe( level );
		}
	} );

	it( 'treats an unknown contrast global as standard', () => {
		expect( normalizeContrast( undefined ) ).toBe( 'standard' );
		expect( normalizeContrast( '1' ) ).toBe( 'standard' );
		expect( normalizeContrast( 'high' ) ).toBe( 'standard' );
	} );
} );
