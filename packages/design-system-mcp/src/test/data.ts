import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createData, type Data } from '../data';
import manifestFixture from './fixtures/manifest.json';
import docsManifestFixture from './fixtures/docs-manifest.json';

const MANIFEST_URL =
	'https://wordpress.github.io/gutenberg/manifests/components.json';
const TOKENS_URL =
	'https://raw.githubusercontent.com/WordPress/gutenberg/refs/heads/trunk/packages/theme/docs/tokens.md';
const DOCS_MANIFEST_URL =
	'https://wordpress.github.io/gutenberg/manifests/docs.json';

const originalFetch = globalThis.fetch;

function mockFetchResponses(
	handlers: Record< string, { ok: boolean; body: unknown } >
) {
	globalThis.fetch = vi.fn( ( url: RequestInfo | URL ) => {
		const urlStr = url.toString();
		const handler = handlers[ urlStr ];
		if ( ! handler ) {
			return Promise.reject(
				new Error( `Unexpected fetch: ${ urlStr }` )
			);
		}
		return Promise.resolve( {
			ok: handler.ok,
			status: handler.ok ? 200 : 500,
			statusText: handler.ok ? 'OK' : 'Internal Server Error',
			json: () => Promise.resolve( handler.body ),
			text: () => Promise.resolve( handler.body as string ),
		} as Response );
	} );
}

describe( 'data', () => {
	let data: Data;

	beforeEach( () => {
		data = createData();
		globalThis.fetch = vi.fn();
	} );

	afterEach( () => {
		globalThis.fetch = originalFetch;
	} );

	it( 'should fetch from the given URLs, with a cache for each instance', async () => {
		const local = createData( {
			componentsManifestUrl: 'http://localhost/components.json',
			designTokensUrl: 'http://localhost/tokens.md',
			docsManifestUrl: 'http://localhost/docs.json',
		} );
		mockFetchResponses( {
			[ MANIFEST_URL ]: { ok: true, body: manifestFixture },
			'http://localhost/components.json': {
				ok: true,
				body: { v: 0, components: {} },
			},
			'http://localhost/tokens.md': { ok: true, body: '# Local' },
			'http://localhost/docs.json': {
				ok: true,
				body: { v: 0, docs: {} },
			},
		} );

		await data.getComponents();

		expect( await local.getComponents() ).toEqual( [] );
		expect( await local.getDesignTokens() ).toEqual( {
			content: '# Local',
		} );
		expect( await local.getPatterns() ).toEqual( [] );
	} );

	describe( 'getComponents', () => {
		it( 'should fetch manifest and return parsed components', async () => {
			mockFetchResponses( {
				[ MANIFEST_URL ]: { ok: true, body: manifestFixture },
			} );

			const result = await data.getComponents();

			expect( result ).toEqual( [
				{
					name: 'Badge',
					description: 'A badge.',
					packageName: '@wordpress/ui',
				},
				{
					name: 'Button',
					description: 'A button.',
					packageName: '@wordpress/components',
				},
			] );
		} );

		it( 'should cache the manifest across calls', async () => {
			mockFetchResponses( {
				[ MANIFEST_URL ]: { ok: true, body: manifestFixture },
			} );

			await data.getComponents();
			await data.getComponents();

			expect( globalThis.fetch ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'should throw on fetch failure', async () => {
			mockFetchResponses( {
				[ MANIFEST_URL ]: { ok: false, body: null },
			} );

			await expect( data.getComponents() ).rejects.toThrow(
				'Failed to fetch components manifest'
			);
		} );
	} );

	describe( 'getComponentDetail', () => {
		it( 'should return detail for a matching component', async () => {
			mockFetchResponses( {
				[ MANIFEST_URL ]: { ok: true, body: manifestFixture },
			} );

			const result = await data.getComponentDetail( 'Button' );

			expect( result ).toEqual( {
				name: 'Button',
				description: 'A button.',
				packageName: '@wordpress/components',
				importStatement:
					"import { Button } from '@wordpress/components';",
				props: [
					{
						name: 'variant',
						type: 'string',
						required: false,
						description: 'The variant.',
						defaultValue: null,
					},
				],
				stories: [ { name: 'Default', snippet: '<Button />' } ],
			} );
		} );

		it( 'should return null for non-existent component', async () => {
			mockFetchResponses( {
				[ MANIFEST_URL ]: { ok: true, body: manifestFixture },
			} );

			expect( await data.getComponentDetail( 'NonExistent' ) ).toBeNull();
		} );

		it( 'should share cache with getComponents', async () => {
			mockFetchResponses( {
				[ MANIFEST_URL ]: { ok: true, body: manifestFixture },
			} );

			await data.getComponents();
			await data.getComponentDetail( 'Button' );

			expect( globalThis.fetch ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'getDesignTokens', () => {
		it( 'should fetch and return token content', async () => {
			mockFetchResponses( {
				[ TOKENS_URL ]: {
					ok: true,
					body: '# Tokens\n\n| token | value |',
				},
			} );

			const result = await data.getDesignTokens();

			expect( result ).toEqual( {
				content: '# Tokens\n\n| token | value |',
			} );
		} );

		it( 'should cache tokens across calls', async () => {
			mockFetchResponses( {
				[ TOKENS_URL ]: { ok: true, body: '# Tokens' },
			} );

			await data.getDesignTokens();
			await data.getDesignTokens();

			expect( globalThis.fetch ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'should throw on fetch failure', async () => {
			mockFetchResponses( {
				[ TOKENS_URL ]: { ok: false, body: null },
			} );

			await expect( data.getDesignTokens() ).rejects.toThrow(
				'Failed to fetch design tokens'
			);
		} );
	} );

	describe( 'getPatterns', () => {
		it( 'should return every pattern in the docs manifest', async () => {
			mockFetchResponses( {
				[ DOCS_MANIFEST_URL ]: { ok: true, body: docsManifestFixture },
			} );

			expect( await data.getPatterns() ).toMatchObject( [
				{
					slug: 'destructive-actions',
					title: 'Destructive Actions',
					description:
						'How to present actions that remove or delete content.',
				},
				{
					slug: 'error-messages',
					title: 'Error Messages',
					description: 'How to write an error message.',
				},
			] );
		} );

		it( 'should cache the manifest across calls', async () => {
			mockFetchResponses( {
				[ DOCS_MANIFEST_URL ]: { ok: true, body: docsManifestFixture },
			} );

			await data.getPatterns();
			await data.getPatternDetail( 'error-messages' );

			expect( globalThis.fetch ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'should throw on fetch failure', async () => {
			mockFetchResponses( {
				[ DOCS_MANIFEST_URL ]: { ok: false, body: null },
			} );

			await expect( data.getPatterns() ).rejects.toThrow(
				'Failed to fetch docs manifest'
			);
		} );
	} );

	describe( 'getPatternDetail', () => {
		it( 'should return the document for a slug', async () => {
			mockFetchResponses( {
				[ DOCS_MANIFEST_URL ]: { ok: true, body: docsManifestFixture },
			} );

			expect( await data.getPatternDetail( 'error-messages' ) ).toEqual( {
				slug: 'error-messages',
				title: 'Error Messages',
				description: 'How to write an error message.',
				content: '# Error Messages\n\nHow to write an error message.',
			} );
		} );

		it( 'should ignore casing and surrounding space in the slug', async () => {
			mockFetchResponses( {
				[ DOCS_MANIFEST_URL ]: { ok: true, body: docsManifestFixture },
			} );

			expect(
				await data.getPatternDetail( '  Error-Messages ' )
			).toMatchObject( { slug: 'error-messages' } );
		} );

		it( 'should return null for an unknown pattern', async () => {
			mockFetchResponses( {
				[ DOCS_MANIFEST_URL ]: { ok: true, body: docsManifestFixture },
			} );

			expect( await data.getPatternDetail( 'nope' ) ).toBeNull();
		} );
	} );
} );
