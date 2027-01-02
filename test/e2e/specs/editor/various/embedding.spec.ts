import type { Page } from '@playwright/test';
import { test as base, expect } from '@wordpress/e2e-test-utils-playwright';
import type { Editor } from '@wordpress/e2e-test-utils-playwright';

const EMBED_URLS = [
	'/oembed/1.0/proxy',
	`rest_route=${ encodeURIComponent( '/oembed/1.0/proxy' ) }`,
];

const MOCK_EMBED_WORDPRESS_SUCCESS_RESPONSE = {
	url: 'https://developer.wordpress.org/block-editor/reference-guides/block-api/block-attributes/',
	html: '<div class="wp-embedded-content" data-secret="shhhh it is a secret"></div>',
	type: 'rich',
	provider_name: 'WordPress',
	provider_url: 'https://wordpress.org',
	version: '1.0',
};

const MOCK_EMBED_RICH_SUCCESS_RESPONSE = {
	url: 'https://twitter.com/notnownikki',
	html: '<p>Mock success response.</p>',
	type: 'rich',
	provider_name: 'Twitter',
	provider_url: 'https://twitter.com',
	version: '1.0',
};

const MOCK_EMBED_PHOTO_SUCCESS_RESPONSE = {
	url: 'https://cloudup.com/cQFlxqtY4ob',
	html: '<p>Mock success response.</p>',
	type: 'photo',
	provider_name: 'Cloudup',
	provider_url: 'https://cloudup.com',
	version: '1.0',
};

const MOCK_EMBED_VIDEO_SUCCESS_RESPONSE = {
	url: 'https://www.youtube.com/watch?v=lXMskKTw3Bc',
	html: '<iframe width="16" height="9"></iframe>',
	type: 'video',
	provider_name: 'YouTube',
	provider_url: 'https://youtube.com',
	version: '1.0',
};

const MOCK_BAD_EMBED_PROVIDER_RESPONSE = {
	url: 'https://twitter.com/thatbunty',
	html: false,
	provider_name: 'Embed Provider',
	version: '1.0',
};

const MOCK_CANT_EMBED_RESPONSE = {
	provider_name: 'Embed Handler',
	html: '<a href="https://twitter.com/wooyaygutenberg123454312">https://twitter.com/wooyaygutenberg123454312</a>',
};

// What the proxy returns for an untrusted provider whose HTML has no iframe:
// core drops the HTML but keeps the type.
const MOCK_UNTRUSTED_NO_IFRAME_RESPONSE = {
	url: 'https://mastodon.social/@Mastodon/117466985005297414',
	html: false,
	type: 'rich',
	provider_name: 'mastodon.social',
	provider_url: 'https://mastodon.social',
	version: '1.0',
};

const MOCK_BAD_WORDPRESS_RESPONSE = {
	code: 'oembed_invalid_url',
	message: 'Not Found',
	data: {
		status: 404,
	},
	html: false,
};

const test = base.extend< { embedUtils: EmbedUtils } >( {
	embedUtils: async ( { page, editor }, use ) => {
		await use( new EmbedUtils( { page, editor } ) );
	},
} );

test.describe( 'Embedding content', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'should render embeds in the correct state', async ( {
		page,
		editor,
		embedUtils,
	} ) => {
		await embedUtils.interceptRequests( {
			'https://twitter.com/notnownikki': MOCK_EMBED_RICH_SUCCESS_RESPONSE,
			'https://twitter.com/wooyaygutenberg123454312':
				MOCK_CANT_EMBED_RESPONSE,
			'https://wordpress.org/gutenberg/handbook':
				MOCK_BAD_WORDPRESS_RESPONSE,
			'https://twitter.com/thatbunty': MOCK_BAD_EMBED_PROVIDER_RESPONSE,
			'https://mastodon.social/@Mastodon/117466985005297414':
				MOCK_UNTRUSTED_NO_IFRAME_RESPONSE,
			'https://developer.wordpress.org/block-editor/reference-guides/block-api/block-attributes/':
				MOCK_EMBED_WORDPRESS_SUCCESS_RESPONSE,
			'https://www.youtube.com/watch?v=lXMskKTw3Bc':
				MOCK_EMBED_VIDEO_SUCCESS_RESPONSE,
			'https://cloudup.com/cQFlxqtY4ob':
				MOCK_EMBED_PHOTO_SUCCESS_RESPONSE,
		} );

		const currentEmbedBlock = editor.canvas
			.getByRole( 'document', { name: 'Block' } )
			.last();

		await embedUtils.insertEmbed( 'https://twitter.com/notnownikki' );
		await expect(
			currentEmbedBlock.locator( 'iframe' ),
			'Valid embed. Should render valid element.'
		).toHaveAttribute( 'title', 'Embedded content from twitter.com' );

		await embedUtils.insertEmbed(
			'https://twitter.com/wooyaygutenberg123454312'
		);
		await expect(
			currentEmbedBlock.getByRole( 'textbox', { name: 'Embed URL' } ),
			'Valid provider; invalid content. Should render failed, edit state.'
		).toHaveValue( 'https://twitter.com/wooyaygutenberg123454312' );

		await embedUtils.insertEmbed(
			'https://wordpress.org/gutenberg/handbook'
		);
		await expect(
			currentEmbedBlock.getByRole( 'textbox', { name: 'Embed URL' } ),
			'WordPress invalid content. Should render failed, edit state.'
		).toHaveValue( 'https://wordpress.org/gutenberg/handbook' );

		await embedUtils.insertEmbed( 'https://twitter.com/thatbunty' );
		await expect(
			currentEmbedBlock.getByRole( 'textbox', { name: 'Embed URL' } ),
			'Provider whose oembed API has gone wrong. Should render failed, edit state.'
		).toHaveValue( 'https://twitter.com/thatbunty' );

		// Check the result once the preview response is handled.
		const mastodonPreview = page.waitForResponse(
			( response ) =>
				new URL( response.url() ).searchParams.get( 'url' ) ===
				'https://mastodon.social/@Mastodon/117466985005297414'
		);
		await embedUtils.insertEmbed(
			'https://mastodon.social/@Mastodon/117466985005297414'
		);
		await mastodonPreview;
		await expect(
			currentEmbedBlock.getByText(
				'Sorry, this content could not be embedded.',
				{ exact: true }
			),
			'Untrusted provider whose html core dropped. Should render failed, edit state.'
		).toBeVisible();

		await embedUtils.insertEmbed(
			'https://developer.wordpress.org/block-editor/reference-guides/block-api/block-attributes/'
		);
		await expect(
			currentEmbedBlock,
			'WordPress valid content. Should render valid figure element.'
		).toHaveClass( /wp-block-embed/ );

		await embedUtils.insertEmbed(
			'https://www.youtube.com/watch?v=lXMskKTw3Bc'
		);
		await expect(
			currentEmbedBlock,
			'Video content. Should render valid figure element, and include the aspect ratio class.'
		).toHaveClass( /wp-embed-aspect-16-9/ );

		await embedUtils.insertEmbed( 'https://cloudup.com/cQFlxqtY4ob' );
		await expect(
			currentEmbedBlock.locator( 'iframe' ),
			'Photo content. Should render valid iframe element.'
		).toHaveAttribute( 'title', 'Embedded content from cloudup.com' );
	} );

	// See https://github.com/WordPress/gutenberg/issues/73288.
	test( 'should send a referrer from iframes inside embed previews @webkit', async ( {
		page,
		embedUtils,
	} ) => {
		await embedUtils.interceptRequests( {
			'https://www.youtube.com/watch?v=lXMskKTw3Bc': {
				...MOCK_EMBED_VIDEO_SUCCESS_RESPONSE,
				html: '<iframe title="YouTube video" src="https://www.youtube.com/embed/lXMskKTw3Bc"></iframe>',
			},
		} );
		const embedRequest = page.waitForRequest(
			'https://www.youtube.com/embed/lXMskKTw3Bc'
		);
		await page.route( 'https://www.youtube.com/embed/**', ( route ) =>
			route.fulfill( { contentType: 'text/html', body: '' } )
		);

		await embedUtils.insertEmbed(
			'https://www.youtube.com/watch?v=lXMskKTw3Bc'
		);

		expect( await ( await embedRequest ).headerValue( 'referer' ) ).toBe(
			`${ new URL( page.url() ).origin }/`
		);
	} );

	test( 'should allow the user to convert unembeddable URLs to a paragraph with a link in it', async ( {
		editor,
		embedUtils,
	} ) => {
		await embedUtils.interceptRequests( {
			'https://twitter.com/wooyaygutenberg123454312':
				MOCK_CANT_EMBED_RESPONSE,
		} );
		await embedUtils.insertEmbed(
			'https://twitter.com/wooyaygutenberg123454312'
		);

		const embedBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Embed',
		} );

		await expect( embedBlock ).toContainText(
			'Sorry, this content could not be embedded.'
		);

		await embedBlock
			.getByRole( 'button', { name: 'Convert to link' } )
			.click();

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: {
					content:
						'<a href="https://twitter.com/wooyaygutenberg123454312">https://twitter.com/wooyaygutenberg123454312</a>',
				},
			},
		] );
	} );

	// Reason: A possible regression of https://github.com/WordPress/gutenberg/pull/14705.
	test( 'should retry embeds that could not be embedded with trailing slashes, without the trailing slashes', async ( {
		editor,
		embedUtils,
	} ) => {
		await embedUtils.interceptRequests( {
			'https://twitter.com/notnownikki/':
				MOCK_BAD_EMBED_PROVIDER_RESPONSE,
			'https://twitter.com/notnownikki': MOCK_EMBED_RICH_SUCCESS_RESPONSE,
		} );
		await embedUtils.insertEmbed( 'https://twitter.com/notnownikki/' );

		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Block: X',
			} )
		).toBeVisible();
	} );

	test( 'should allow the user to try embedding a failed URL again', async ( {
		editor,
		embedUtils,
	} ) => {
		await embedUtils.interceptRequests( {
			'https://twitter.com/wooyaygutenberg123454312':
				MOCK_CANT_EMBED_RESPONSE,
		} );
		await embedUtils.insertEmbed(
			'https://twitter.com/wooyaygutenberg123454312'
		);

		const embedBlock = editor.canvas.getByRole( 'document', {
			name: 'Block: Embed',
		} );

		await expect( embedBlock ).toContainText(
			'Sorry, this content could not be embedded.'
		);

		await embedUtils.interceptRequests( {
			'https://twitter.com/wooyaygutenberg123454312':
				MOCK_EMBED_RICH_SUCCESS_RESPONSE,
		} );

		await embedBlock.getByRole( 'button', { name: 'Try again' } ).click();
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Block: X',
			} )
		).toBeVisible();
	} );

	test( 'should switch to the WordPress block correctly', async ( {
		editor,
		embedUtils,
		requestUtils,
	} ) => {
		const post = await requestUtils.createPost( {
			title: 'Local embed test',
			content: 'Hello there!',
			status: 'publish',
		} );

		await embedUtils.insertEmbed( post.link );
		await expect(
			editor.canvas.getByRole( 'document', { name: 'Block: Embed' } )
		).toBeVisible();
	} );

	test( 'should save responsive classes when an embed with a prefilled URL upgrades to a variation', async ( {
		editor,
		embedUtils,
	} ) => {
		const { url } = MOCK_EMBED_VIDEO_SUCCESS_RESPONSE;
		await embedUtils.interceptRequests( {
			[ url ]: MOCK_EMBED_VIDEO_SUCCESS_RESPONSE,
		} );

		await editor.insertBlock( {
			name: 'core/embed',
			attributes: { url, className: 'custom-class' },
		} );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/embed',
				attributes: {
					url,
					providerNameSlug: 'youtube',
					type: 'video',
					responsive: true,
					className:
						'custom-class wp-embed-aspect-16-9 wp-has-aspect-ratio',
				},
			},
		] );

		expect( await editor.getEditedPostContent() ).toContain(
			'<figure class="wp-block-embed is-type-video is-provider-youtube wp-block-embed-youtube custom-class wp-embed-aspect-16-9 wp-has-aspect-ratio">'
		);
	} );

	test( 'should save responsive classes for a Vimeo player URL', async ( {
		editor,
		embedUtils,
	} ) => {
		const url = 'https://player.vimeo.com/video/80575038';
		await embedUtils.interceptRequests( {
			[ url ]: {
				html: '<iframe width="600" height="480"></iframe>',
				type: 'video',
				provider_name: 'Vimeo',
			},
		} );

		await embedUtils.insertEmbed( url );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/embed',
				attributes: {
					url,
					providerNameSlug: 'vimeo',
					responsive: true,
					className: 'wp-embed-aspect-4-3 wp-has-aspect-ratio',
				},
			},
		] );
	} );

	test( 'should undo URL submit and preview-driven upgrade in a single step', async ( {
		editor,
		embedUtils,
		pageUtils,
	} ) => {
		await embedUtils.interceptRequests( {
			'https://www.youtube.com/watch?v=lXMskKTw3Bc':
				MOCK_EMBED_VIDEO_SUCCESS_RESPONSE,
		} );

		await embedUtils.insertEmbed(
			'https://www.youtube.com/watch?v=lXMskKTw3Bc'
		);

		// Wait for the block to upgrade to the YouTube variant.
		await expect(
			editor.canvas.getByRole( 'document', {
				name: 'Block: YouTube Embed',
			} )
		).toBeVisible();

		await pageUtils.pressKeys( 'primary+z' );

		await expect(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Embed' } )
				.getByRole( 'textbox', { name: 'Embed URL' } )
		).toHaveValue( 'https://www.youtube.com/watch?v=lXMskKTw3Bc' );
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
