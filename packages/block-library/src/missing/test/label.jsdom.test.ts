import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerBlockType, unregisterBlockType } from '@wordpress/blocks';
import { settings } from '..';

describe( 'Missing block __experimentalLabel', () => {
	const getLabel = settings!.__experimentalLabel!;

	beforeAll( () => {
		registerBlockType( 'test/registered', {
			apiVersion: 3,
			title: 'Registered Block',
			category: 'text',
			save: () => null,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( 'test/registered' );
	} );

	it( 'returns the title of the original block type when it is registered', () => {
		expect(
			getLabel(
				{ originalName: 'test/registered' },
				{ context: 'accessibility' }
			)
		).toBe( 'Registered Block' );
	} );

	it( 'returns an empty string when the original block type is not registered', () => {
		expect(
			getLabel(
				{ originalName: 'test/not-registered' },
				{ context: 'accessibility' }
			)
		).toBe( '' );
	} );

	it( 'returns undefined outside the accessibility context', () => {
		expect(
			getLabel(
				{ originalName: 'test/registered' },
				{ context: 'list-view' }
			)
		).toBeUndefined();
	} );
} );
