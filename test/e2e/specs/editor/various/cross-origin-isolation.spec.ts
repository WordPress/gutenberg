import type { Page } from '@playwright/test';
import { test as base, expect } from '@wordpress/e2e-test-utils-playwright';
import type { Editor } from '@wordpress/e2e-test-utils-playwright';

/**
 * Returns the major Chromium version from the browser's user agent, or 0 if not Chromium.
 *
 * @param page Playwright page object.
 * @return Major Chromium version.
 */
async function getChromiumMajorVersion( page: Page ) {
	return page.evaluate( () => {
		const match = window.navigator.userAgent.match( /Chrome\/(\d+)/ );
		return match ? parseInt( match[ 1 ], 10 ) : 0;
	} );
}

const EMBED_URLS = [
	'/oembed/1.0/proxy',
	`rest_route=${ encodeURIComponent( '/oembed/1.0/proxy' ) }`,
];

const MOCK_EMBED_RICH_SUCCESS_RESPONSE = {
	url: 'https://twitter.com/notnownikki',
	html: '<p>Mock success response.</p>',
	type: 'rich',
	provider_name: 'Twitter',
	provider_url: 'https://twitter.com',
	version: '1.0',
};

const test = base.extend< { embedUtils: EmbedUtils } >( {
	embedUtils: async ( { page, editor }, use ) => {
		await use( new EmbedUtils( { page, editor } ) );
	},
} );

test.describe( 'Document-Isolation-Policy', () => {
	test.beforeEach( async ( { admin, page } ) => {
		// These tests only apply to Chromium 137+.
		test.skip(
			( await getChromiumMajorVersion( page ) ) < 137,
			'Document-Isolation-Policy requires Chromium 137+'
		);

		await admin.createNewPost();
	} );

	test( 'should send Document-Isolation-Policy header', async ( {
		page,
	} ) => {
		// Navigate and capture response headers.
		const response = ( await page.goto( page.url() ) )!;
		const headers = response.headers();

		expect( headers[ 'document-isolation-policy' ] ).toBe(
			'isolate-and-credentialless'
		);
	} );

	test( 'should render all embed previews normally with DIP', async ( {
		editor,
		embedUtils,
	} ) => {
		await embedUtils.interceptRequests( {
			'https://twitter.com/notnownikki': MOCK_EMBED_RICH_SUCCESS_RESPONSE,
		} );

		await embedUtils.insertEmbed( 'https://twitter.com/notnownikki' );

		// With DIP, the embed should render its preview iframe normally.
		const embedBlock = editor.canvas
			.getByRole( 'document', { name: 'Block' } )
			.last();
		const iframe = embedBlock.locator( 'iframe' );
		await expect(
			iframe,
			'Embed should render iframe preview with DIP active'
		).toHaveAttribute( 'title', 'Embedded content from twitter.com' );
	} );
} );

class EmbedUtils {
	#page: Page;
	#editor: Editor;

	constructor( { page, editor }: { page: Page; editor: Editor } ) {
		this.#page = page;
		this.#editor = editor;
	}

	isRESTRoute( url: URL ) {
		return EMBED_URLS.some( ( route ) => {
			return url.href.includes( route );
		} );
	}

	async interceptRequests( responses: Record< string, unknown > ) {
		await this.#page.route(
			( url ) => this.isRESTRoute( url ),
			async ( route, request ) => {
				const embedUrl = new URL( request.url() ).searchParams.get(
					'url'
				);
				const response = responses[ embedUrl! ];

				if ( response ) {
					await route.fulfill( {
						json: response,
					} );
				} else {
					await route.continue();
				}
			}
		);
	}

	async insertEmbed( url: string ) {
		await test.step( `Inserting embed ${ url }`, async () => {
			await this.#editor.insertBlock( { name: 'core/embed' } );
			await this.#editor.canvas
				.getByRole( 'textbox', { name: 'Embed URL' } )
				.last()
				.fill( url );
			await this.#page.keyboard.press( 'Enter' );
		} );
	}
}
