import { test, expect } from '@wordpress/e2e-test-utils-playwright';

// A synced pattern or template part: a header and a "Main" Slot.
const SOURCE_CONTENT = `<!-- wp:paragraph -->
<p>Shell header</p>
<!-- /wp:paragraph -->

<!-- wp:slot {"name":"Main"} -->
<div class="wp-block-slot"><!-- wp:paragraph -->
<p>Default content</p>
<!-- /wp:paragraph --></div>
<!-- /wp:slot -->`;

test.describe( 'Slot block', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [
			'gutenberg-block-experiments',
		] );
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.afterEach( async ( { requestUtils } ) => {
		await Promise.all( [
			requestUtils.deleteAllPosts(),
			requestUtils.deleteAllBlocks(),
			requestUtils.deleteAllTemplates( 'wp_template' ),
			requestUtils.deleteAllTemplates( 'wp_template_part' ),
		] );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.setGutenbergExperiments( [] );
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'fills a Slot of a template part with blocks saved in the template', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		await requestUtils.createTemplate( 'wp_template_part', {
			slug: 'shell',
			title: 'Shell',
			content: SOURCE_CONTENT,
		} );
		await requestUtils.createTemplate( 'wp_template', {
			slug: 'single',
			title: 'Single',
			content:
				'<!-- wp:template-part {"slug":"shell","theme":"emptytheme"} /-->',
		} );

		await admin.visitSiteEditor( {
			postId: 'emptytheme//single',
			postType: 'wp_template',
			canvas: 'edit',
		} );

		// The Slot's blocks are editable in the template. The block is
		// selected directly, as a first click selects the template part in
		// some editors.
		await editor.selectBlocks(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Paragraph' } )
				.filter( { hasText: 'Default content' } )
		);
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' for single posts' );

		// Only the template changes, not the template part.
		await editor.saveSiteEditorEntities( {
			isOnlyCurrentEntityDirty: true,
		} );

		const template = await requestUtils.rest( {
			path: '/wp/v2/templates/emptytheme//single',
			params: { context: 'edit' },
		} );
		expect( template.content.raw ).toContain(
			'<!-- wp:override {"name":"Main"} -->'
		);
		expect( template.content.raw ).toContain(
			'Default content for single posts'
		);

		const templatePart = await requestUtils.rest( {
			path: '/wp/v2/template-parts/emptytheme//shell',
			params: { context: 'edit' },
		} );
		expect( templatePart.content.raw ).not.toContain( 'for single posts' );

		// The front end shows the template's blocks in the Slot.
		const post = await requestUtils.createPost( {
			title: 'A post',
			status: 'publish',
			date_gmt: new Date().toISOString(),
		} );
		await page.goto( `/?p=${ post.id }` );
		await expect( page.getByText( 'Shell header' ) ).toBeVisible();
		await expect(
			page.getByText( 'Default content for single posts' )
		).toBeVisible();
	} );

	test( 'fills a Slot of a synced pattern with blocks saved in the post', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const { id } = ( await requestUtils.createBlock( {
			title: 'Shell',
			status: 'publish',
			content: SOURCE_CONTENT,
		} ) ) as { id: number };

		await admin.createNewPost();
		await editor.insertBlock( {
			name: 'core/block',
			attributes: { ref: id },
		} );

		// The Slot's blocks are editable, and saved in the post.
		await editor.selectBlocks(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Paragraph' } )
				.filter( { hasText: 'Default content' } )
		);
		await page.keyboard.press( 'End' );
		await page.keyboard.type( ' for this post' );
		// Blocks can be added to the Slot.
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'A second paragraph' );

		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:block {"ref":${ id }} -->
<!-- wp:override {"name":"Main"} -->
<!-- wp:paragraph -->
<p>Default content for this post</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>A second paragraph</p>
<!-- /wp:paragraph -->
<!-- /wp:override -->
<!-- /wp:block -->`
		);

		// Resetting the Slot shows the pattern's blocks again.
		await page.evaluate( () => {
			const [ slotClientId ] = window.wp.data
				.select( 'core/block-editor' )
				.getBlocksByName( 'core/slot' );
			window.wp.data
				.dispatch( 'core/block-editor' )
				.selectBlock( slotClientId );
		} );
		await editor.clickBlockToolbarButton( 'Reset' );
		await expect
			.poll( editor.getEditedPostContent )
			.toBe( `<!-- wp:block {"ref":${ id }} /-->` );
		await expect(
			editor.canvas
				.getByRole( 'document', { name: 'Block: Paragraph' } )
				.filter( { hasText: 'Default content' } )
		).toBeVisible();
	} );
} );
