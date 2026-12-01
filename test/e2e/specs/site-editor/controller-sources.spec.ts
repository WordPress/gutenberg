import { test, expect } from '@wordpress/e2e-test-utils-playwright';

const PRIVATE_APIS_CONSENT =
	'I acknowledge private features are not for use in themes or plugins and doing so will break in the next version of WordPress.';

const MENU_CONTENT =
	'<!-- wp:navigation-link {"label":"Item","type":"custom","url":"https://example.com/","kind":"custom"} /-->';

// Inner block controllers that render the same entity are copies of each
// other, so each records the entity it renders. Nothing on the canvas shows
// these yet, since only an undo into a nested entity would, so they're read
// from the store.
test.describe( 'Inner block controller sources', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllTemplates( 'wp_template' );
		await requestUtils.deleteAllTemplates( 'wp_template_part' );
		await requestUtils.deleteAllMenus();
		await requestUtils.deleteAllBlocks();
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'records the entity each controller renders', async ( {
		admin,
		editor,
		page,
		requestUtils,
	} ) => {
		const menuA = await requestUtils.createNavigationMenu( {
			title: 'Menu A',
			content: MENU_CONTENT,
		} );
		const menuB = await requestUtils.createNavigationMenu( {
			title: 'Menu B',
			content: MENU_CONTENT,
		} );
		const pattern = await requestUtils.createBlock( {
			title: 'Synced pattern',
			status: 'publish',
			content:
				'<!-- wp:paragraph --><p>Synced pattern content</p><!-- /wp:paragraph -->',
		} );
		// A synced pattern controls its inner blocks but records no entity,
		// so it must not take on the source of the template part around it.
		await requestUtils.createTemplate( 'wp_template_part', {
			slug: 'part-a',
			title: 'Part A',
			content: `<!-- wp:block {"ref":${ pattern.id }} /-->`,
		} );
		await requestUtils.createTemplate( 'wp_template_part', {
			slug: 'part-b',
			title: 'Part B',
			content:
				'<!-- wp:paragraph --><p>Part B content</p><!-- /wp:paragraph -->',
		} );

		await admin.visitSiteEditor( {
			postId: 'emptytheme//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );
		for ( const ref of [ menuA.id, menuA.id, menuB.id ] ) {
			await editor.insertBlock( {
				name: 'core/navigation',
				attributes: { ref },
			} );
		}
		for ( const slug of [ 'part-a', 'part-b' ] ) {
			await editor.insertBlock( {
				name: 'core/template-part',
				attributes: { slug, theme: 'emptytheme' },
			} );
		}
		await expect(
			editor.canvas.getByText( 'Synced pattern content' )
		).toBeVisible();
		await expect(
			editor.canvas.getByText( 'Part B content' )
		).toBeVisible();

		await expect
			.poll( () =>
				page.evaluate( ( consent ) => {
					const { unlock } = (
						window as any
					 ).wp.privateApis.__dangerousOptInToUnstableAPIsOnlyForCoreModules(
						consent,
						'@wordpress/core-data'
					);
					const select = window.wp.data.select( 'core/block-editor' );
					const { getControlledInnerBlocksSource } = unlock( select );
					const sources = ( name: string ) =>
						select
							.getBlocksByName( name )
							.map(
								( clientId: string ) =>
									getControlledInnerBlocksSource(
										clientId
									) ?? 'none'
							)
							.sort();
					// The theme's own header is a template part too.
					const partSources = Object.fromEntries(
						select
							.getBlocksByName( 'core/template-part' )
							.map( ( clientId: string ) => [
								select.getBlockAttributes( clientId ).slug,
								getControlledInnerBlocksSource( clientId ),
							] )
							.filter( ( [ slug ]: [ string ] ) =>
								slug.startsWith( 'part-' )
							)
					);
					return {
						navigation: sources( 'core/navigation' ),
						templatePart: partSources,
						syncedPattern: sources( 'core/block' ),
					};
				}, PRIVATE_APIS_CONSENT )
			)
			.toEqual( {
				navigation: [
					`postType/wp_navigation/${ menuA.id }`,
					`postType/wp_navigation/${ menuA.id }`,
					`postType/wp_navigation/${ menuB.id }`,
				].sort(),
				templatePart: {
					'part-a': 'postType/wp_template_part/emptytheme//part-a',
					'part-b': 'postType/wp_template_part/emptytheme//part-b',
				},
				syncedPattern: [ 'none' ],
			} );
	} );
} );
