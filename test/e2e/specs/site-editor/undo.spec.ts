import type { Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';
import type { Admin, Editor } from '@wordpress/e2e-test-utils-playwright';

declare global {
	interface Window {
		holdIdleCallbacks: () => Promise< void >;
		releaseIdleCallbacks: () => void;
	}
}

test.describe( 'undo', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'does not empty header', async ( { admin, page, editor } ) => {
		await admin.visitSiteEditor( {
			postId: 'emptytheme//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );

		// Check if there's a valid child block with a type (not appender).
		await expect(
			editor.canvas.locator(
				'[data-type="core/template-part"] [data-type]'
			)
		).not.toHaveCount( 0 );

		// insert a block
		await editor.insertBlock( { name: 'core/paragraph' } );

		// undo
		await page
			.getByRole( 'button', {
				name: 'Undo',
			} )
			.click();

		// Check if there's a valid child block with a type (not appender).
		await expect(
			editor.canvas.locator(
				'[data-type="core/template-part"] [data-type]'
			)
		).not.toHaveCount( 0 );
	} );
} );

const CONTAINER_CONTENT =
	'<!-- wp:paragraph --><p>Some container content</p><!-- /wp:paragraph -->' +
	'<!-- wp:paragraph --><p>More container content</p><!-- /wp:paragraph -->';

// Two Template Parts pointing at one entity are both inner block controllers
// synced from the same record, so an edit in one re-syncs the other. That
// re-sync is what these tests pin down: it must not split a typed run into
// separate undo levels, nor strand the caret where the container was entered.
test.describe( 'undo in a container duplicated from one entity', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { admin, editor, requestUtils } ) => {
		await requestUtils.createTemplate( 'wp_template_part', {
			slug: 'content-test',
			title: 'Content Test',
			content: CONTAINER_CONTENT,
		} );

		await admin.visitSiteEditor( {
			postId: 'emptytheme//index',
			postType: 'wp_template',
			canvas: 'edit',
		} );

		for ( let i = 0; i < 2; i++ ) {
			await editor.insertBlock( {
				name: 'core/template-part',
				attributes: { slug: 'content-test', theme: 'emptytheme' },
			} );
		}

		await expect(
			editor.canvas.getByText( 'Some container content' )
		).toHaveCount( 2 );
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllTemplates( 'wp_template' );
		await requestUtils.deleteAllTemplates( 'wp_template_part' );
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'keeps every typed character in a duplicated container', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		const edited = editor.canvas
			.getByText( 'Some container content' )
			.first();
		const duplicate = editor.canvas
			.getByText( 'Some container content' )
			.last();

		// A block overlay covers an unselected Template Part, so the container
		// is clicked before the paragraph inside it.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Content Test' } )
			.first()
			.click();
		await edited.click();
		await pageUtils.pressKeys( 'End' );
		// Typed at a human cadence on purpose: an instant `type()` outruns the
		// re-sync between the two containers and hides the defect.
		await page.keyboard.type( 'Hello', { delay: 150 } );

		// Each keystroke re-syncs the other container. That must not discard
		// the keystrokes that follow it.
		await expect( edited ).toHaveText( 'Some container contentHello' );
		await expect( duplicate ).toHaveText( 'Some container contentHello' );
	} );

	test( 'removes the entire typed run when undoing inside a duplicated container', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		const edited = editor.canvas
			.getByText( 'Some container content' )
			.first();

		// A block overlay covers an unselected Template Part, so the container
		// is clicked before the paragraph inside it.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Content Test' } )
			.first()
			.click();
		await edited.click();
		await pageUtils.pressKeys( 'End' );
		// Typed at a human cadence on purpose: an instant `type()` outruns the
		// re-sync between the two containers and hides the defect.
		await page.keyboard.type( 'Hello', { delay: 150 } );

		await expect( edited ).toHaveText( 'Some container contentHello' );

		await pageUtils.pressKeys( 'primary+z' );

		// One undo level for one typed run, not one level per character.
		await expect( edited ).toHaveText( 'Some container content' );
	} );

	test( 'restores the entire typed run in both containers with one redo', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		const edited = editor.canvas
			.getByText( 'Some container content' )
			.first();
		const duplicate = editor.canvas
			.getByText( 'Some container content' )
			.last();

		// A block overlay covers an unselected Template Part, so the container
		// is clicked before the paragraph inside it.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Content Test' } )
			.first()
			.click();
		await edited.click();
		await pageUtils.pressKeys( 'End' );
		// Typed at a human cadence on purpose: an instant `type()` outruns the
		// re-sync between the two containers and hides the defect.
		await page.keyboard.type( 'Hello', { delay: 150 } );
		await expect( duplicate ).toHaveText( 'Some container contentHello' );

		await pageUtils.pressKeys( 'primary+z' );
		await expect( edited ).toHaveText( 'Some container content' );
		await expect( duplicate ).toHaveText( 'Some container content' );

		await pageUtils.pressKeys( 'primaryShift+z' );
		await expect( edited ).toHaveText( 'Some container contentHello' );
		await expect( duplicate ).toHaveText( 'Some container contentHello' );
	} );
} );

// Opens the index template and inserts Part A and Part B at its end. Extra
// attributes for Part B, such as a tag name, let a test tell it apart.
async function insertParts(
	{ admin, editor }: { admin: Admin; editor: Editor },
	partBAttributes = {}
) {
	await admin.visitSiteEditor( {
		postId: 'emptytheme//index',
		postType: 'wp_template',
		canvas: 'edit',
	} );

	for ( const slug of [ 'part-a', 'part-b' ] ) {
		await editor.insertBlock( {
			name: 'core/template-part',
			attributes: {
				slug,
				theme: 'emptytheme',
				...( slug === 'part-b' && partBAttributes ),
			},
		} );
	}

	await expect( editor.canvas.getByText( 'Part B text' ) ).toBeVisible();
}

// Pins the race between a container's async render and an undo. Lets a test
// keep the browser from running idle callbacks, which is when blocks rendered
// in async mode catch up with store changes, and keeps a Template Part
// rendered as an aside counted as off the canvas viewport. Must run before the
// page loads.
async function pinAsideOffScreen( page: Page ) {
	await page.addInitScript( () => {
		const requestIdleCallback = window.requestIdleCallback;
		let heldCallbacks: Parameters< typeof requestIdleCallback >[] | null =
			null;
		window.requestIdleCallback = ( ...args ) => {
			if ( heldCallbacks ) {
				heldCallbacks.push( args );
				return 0;
			}
			return requestIdleCallback( ...args );
		};
		// Resolves once the idle callbacks scheduled before the hold have
		// run, so that none of them runs later.
		window.holdIdleCallbacks = () => {
			heldCallbacks ??= [];
			return new Promise( ( resolve ) =>
				requestIdleCallback( () => resolve() )
			);
		};
		window.releaseIdleCallbacks = () => {
			const callbacks = heldCallbacks ?? [];
			heldCallbacks = null;
			callbacks.forEach( ( args ) => requestIdleCallback( ...args ) );
		};

		// Keeps the Template Part rendered as an aside, Part B, counted
		// as off the canvas viewport from its first report: the block
		// list's IntersectionObserver reports it as not intersecting,
		// whatever the scroll position.
		const NativeObserver = window.IntersectionObserver;
		window.IntersectionObserver = class extends NativeObserver {
			constructor(
				callback: IntersectionObserverCallback,
				options?: IntersectionObserverInit
			) {
				super(
					( entries, observer ) =>
						callback(
							entries.map( ( entry ) =>
								entry.target.matches?.(
									'aside[data-type="core/template-part"]'
								)
									? ( {
											target: entry.target,
											isIntersecting: false,
										} as IntersectionObserverEntry )
									: entry
							),
							observer
						),
					options
				);
			}
		};
	} );
}

// Two Template Parts backed by different entities are two inner block
// controllers. An undo that reverts an edit in one of them while the caret sits
// in the other brings the caret back to the reverted block, the way it does for
// blocks at the root of the document. An undo of a Template Part's own entity
// never changes the selection recorded on the root record, so the canvas uses
// the selection the Template Part noted when it sent the edit out.
test.describe( 'undo across containers of different entities', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'emptytheme' );
	} );

	test.beforeEach( async ( { requestUtils } ) => {
		for ( const part of [ 'A', 'B' ] ) {
			await requestUtils.createTemplate( 'wp_template_part', {
				slug: `part-${ part.toLowerCase() }`,
				title: `Part ${ part }`,
				content: `<!-- wp:paragraph --><p>Part ${ part } text</p><!-- /wp:paragraph -->`,
			} );
		}
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllTemplates( 'wp_template_part' );
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'returns the caret to the reverted container', async ( {
		admin,
		editor,
		page,
		pageUtils,
	} ) => {
		await insertParts( { admin, editor } );

		const partA = editor.canvas.getByText( 'Part A text' );
		const partB = editor.canvas.getByText( 'Part B text' );

		const containerTexts = () =>
			page.evaluate( () => {
				const { getBlocksByName, getBlockOrder, getBlockAttributes } =
					window.wp.data.select( 'core/block-editor' );
				// The template also carries the theme's header part.
				return getBlocksByName( 'core/template-part' )
					.filter( ( clientId: string ) =>
						getBlockAttributes( clientId ).slug.startsWith(
							'part-'
						)
					)
					.map( ( clientId: string ) =>
						getBlockAttributes(
							getBlockOrder( clientId )[ 0 ]
						)?.content?.toString?.()
					);
			} );

		// A block overlay covers an unselected Template Part, so each
		// container is clicked before the paragraph inside it.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Part A' } )
			.click();
		await partA.click();
		await pageUtils.pressKeys( 'End' );
		await page.keyboard.type( '-a' );
		await expect
			.poll( containerTexts )
			.toEqual( [ 'Part A text-a', 'Part B text' ] );

		// Only click into the second container: typing there too is not
		// recorded as an undo level of its own, on trunk as here, which is a
		// separate bug in the undo history.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Part B' } )
			.click();
		await partB.click();
		await expect
			.poll( () =>
				page.evaluate( () => {
					const { getSelectedBlockClientId, getBlockAttributes } =
						window.wp.data.select( 'core/block-editor' );
					return getBlockAttributes(
						getSelectedBlockClientId()
					)?.content?.toString?.();
				} )
			)
			.toBe( 'Part B text' );

		await pageUtils.pressKeys( 'primary+z' );
		await expect
			.poll( containerTexts )
			.toEqual( [ 'Part A text', 'Part B text' ] );

		// The caret was in the second container and has to follow the undo
		// into the first one.
		const selected = await page.evaluate( () => {
			const { getSelectedBlockClientId, getBlockAttributes } =
				window.wp.data.select( 'core/block-editor' );
			const clientId = getSelectedBlockClientId();
			return clientId
				? getBlockAttributes( clientId )?.content?.toString?.()
				: null;
		} );
		expect( selected ).toBe( 'Part A text' );

		// The first container's field has focus, with the caret where the
		// undone typing started rather than at the start of the paragraph.
		await page.keyboard.type( '!' );
		await expect
			.poll( containerTexts )
			.toEqual( [ 'Part A text!', 'Part B text' ] );
	} );

	test( 'keeps focus on the Undo button when it moves the selection to another container', async ( {
		admin,
		editor,
		page,
	} ) => {
		await insertParts( { admin, editor } );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Part A' } )
			.click();
		await editor.canvas.getByText( 'Part A text' ).click();
		await page.keyboard.press( 'End' );
		await page.keyboard.type( '-a' );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Part B' } )
			.click();
		await editor.canvas.getByText( 'Part B text' ).click();

		const undoButton = page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Undo' } );
		await undoButton.focus();
		await page.keyboard.press( 'Enter' );
		await expect(
			editor.canvas.getByText( 'Part A text', { exact: true } )
		).toBeVisible();

		// A keyboard user can press the button again.
		await expect( undoButton ).toBeFocused();
	} );

	test( 'returns the caret to the edited field of a block with several fields', async ( {
		admin,
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		await requestUtils.rest( {
			method: 'POST',
			path: '/wp/v2/template-parts/emptytheme//part-a',
			data: {
				content:
					'<!-- wp:paragraph --><p>Part A text</p><!-- /wp:paragraph -->' +
					'<!-- wp:pullquote --><figure class="wp-block-pullquote"><blockquote><p>Quote text</p><cite>Citation text</cite></blockquote></figure><!-- /wp:pullquote -->',
			},
		} );
		await insertParts( { admin, editor } );

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Part A' } )
			.click();
		await editor.canvas.getByText( 'Citation text' ).click();
		await pageUtils.pressKeys( 'End' );
		await page.keyboard.type( '-c' );
		await expect(
			editor.canvas.getByText( 'Citation text-c' )
		).toBeVisible();

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Part B' } )
			.click();
		await editor.canvas.getByText( 'Part B text' ).click();

		await pageUtils.pressKeys( 'primary+z' );
		await expect(
			editor.canvas.getByText( 'Citation text', { exact: true } )
		).toBeVisible();

		// The caret goes back to the citation, where the edit was made,
		// not to the quote text.
		await page.keyboard.type( '!' );
		await expect(
			editor.canvas.getByText( 'Citation text!', { exact: true } )
		).toBeVisible();
		await expect(
			editor.canvas.getByText( 'Quote text', { exact: true } )
		).toBeVisible();
	} );

	test( 'returns the caret to where a redone edit ended after Backspace', async ( {
		admin,
		editor,
		page,
		pageUtils,
	} ) => {
		await insertParts( { admin, editor } );

		const partA = editor.canvas.getByText( 'Part A text' );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Part A' } )
			.click();
		await partA.click();
		await pageUtils.pressKeys( 'End' );
		// Removing an empty paragraph with Backspace leaves an edge
		// position of -1 in the store, which the next edit records.
		await page.keyboard.press( 'Enter' );
		await page.keyboard.press( 'Backspace' );
		await pageUtils.pressKeys( 'Home' );
		await pageUtils.pressKeys( 'ArrowRight', { times: 4 } );
		await page.keyboard.type( 'Q' );
		await expect(
			editor.canvas.getByText( 'PartQ A text', { exact: true } )
		).toBeVisible();

		const partB = editor.canvas.getByText( 'Part B text' );
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Part B' } )
			.click();
		await partB.click();
		await pageUtils.pressKeys( 'primary+z' );
		await expect(
			editor.canvas.getByText( 'Part A text', { exact: true } )
		).toBeVisible();

		await editor.canvas
			.getByRole( 'document', { name: 'Block: Part B' } )
			.click();
		await partB.click();
		await pageUtils.pressKeys( 'primary+shift+z' );
		await expect(
			editor.canvas.getByText( 'PartQ A text', { exact: true } )
		).toBeVisible();

		// The caret goes back to where the redone edit ended, after the
		// "Q", not to the end of the paragraph.
		await page.keyboard.type( '!' );
		await expect(
			editor.canvas.getByText( 'PartQ! A text', { exact: true } )
		).toBeVisible();
	} );

	test( 'keeps typing in the container an undo returns the caret to', async ( {
		admin,
		editor,
		page,
		pageUtils,
	} ) => {
		await insertParts( { admin, editor } );
		const partA = editor.canvas.getByText( 'Part A text' );

		// A block overlay covers an unselected Template Part, so the container
		// is clicked before the paragraph inside it.
		await editor.canvas
			.getByRole( 'document', { name: 'Block: Part A' } )
			.click();
		await partA.click();
		await pageUtils.pressKeys( 'End' );
		await page.keyboard.type( '-a' );
		await expect( partA ).toHaveText( 'Part A text-a' );

		// Inserting at the root moves the caret out of the container.
		await editor.insertBlock( { name: 'core/separator' } );

		// The number of undo levels the two edits produce is not fixed.
		await expect( async () => {
			await pageUtils.pressKeys( 'primary+z' );
			await expect( partA ).toHaveText( 'Part A text', {
				timeout: 1000,
			} );
		} ).toPass();

		await page.keyboard.type( '!' );
		await expect( partA ).toHaveText( 'Part A text!' );
	} );

	test( 'undoes typing in each container in the reverse order', async ( {
		admin,
		editor,
		page,
		pageUtils,
	} ) => {
		await pinAsideOffScreen( page );
		await insertParts( { admin, editor }, { tagName: 'aside' } );

		const containerTexts = () =>
			page.evaluate( () => {
				const { getBlocksByName, getBlockOrder, getBlockAttributes } =
					window.wp.data.select( 'core/block-editor' );
				// The template also carries the theme's header part.
				return getBlocksByName( 'core/template-part' )
					.filter( ( clientId: string ) =>
						getBlockAttributes( clientId ).slug.startsWith(
							'part-'
						)
					)
					.map( ( clientId: string ) =>
						getBlockAttributes(
							getBlockOrder( clientId )[ 0 ]
						)?.content?.toString?.()
					);
			} );

		// A block that is neither visible nor selected renders in async mode:
		// it catches up with store changes only when the browser is idle.
		// Part B counts as off the canvas viewport, as it does until
		// visibility is first reported or when scrolled out of view, and
		// idle callbacks are held, as on a busy page or with a quick undo.
		// Part B holds the caret, so it still has to render each change it
		// sends to its entity, or it misses the undo that brings the entity
		// back to what it last rendered. Wait for the first visibility
		// report, so that the other blocks count as visible.
		await expect
			.poll( () =>
				page.evaluate(
					() =>
						window.wp.data
							.select( 'core/block-editor' )
							.__unstableGetVisibleBlocks().size
				)
			)
			.toBeGreaterThan( 0 );

		// A block overlay covers an unselected Template Part, so each
		// container is clicked before the paragraph inside it.
		for ( const part of [ 'A', 'B' ] ) {
			if ( part === 'B' ) {
				await page.evaluate( () => window.holdIdleCallbacks() );
			}

			await editor.canvas
				.getByRole( 'document', { name: `Block: Part ${ part }` } )
				.click();
			await editor.canvas.getByText( `Part ${ part } text` ).click();
			await pageUtils.pressKeys( 'End' );
			await page.keyboard.type( `-${ part.toLowerCase() }` );
		}

		await expect
			.poll( containerTexts )
			.toEqual( [ 'Part A text-a', 'Part B text-b' ] );

		// The race is only pinned while Part B still counts as off the
		// viewport: if it were reported visible again, it would render
		// synchronously, and the test would pass without the fix.
		expect(
			await page.evaluate( () => {
				const {
					getBlocksByName,
					getBlockAttributes,
					__unstableGetVisibleBlocks,
				} = window.wp.data.select( 'core/block-editor' );
				const [ partB ] = getBlocksByName(
					'core/template-part'
				).filter(
					( clientId: string ) =>
						getBlockAttributes( clientId ).slug === 'part-b'
				);
				return __unstableGetVisibleBlocks().has( partB );
			} )
		).toBe( false );

		await pageUtils.pressKeys( 'primary+z' );
		await expect
			.poll( containerTexts )
			.toEqual( [ 'Part A text-a', 'Part B text' ] );

		await page.evaluate( () => window.releaseIdleCallbacks() );
		await pageUtils.pressKeys( 'primary+z' );
		await expect
			.poll( containerTexts )
			.toEqual( [ 'Part A text', 'Part B text' ] );
	} );
} );
