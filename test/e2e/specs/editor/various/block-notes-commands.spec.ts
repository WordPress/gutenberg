import type { Page } from '@playwright/test';
import { test as baseTest, expect } from '@wordpress/e2e-test-utils-playwright';
import type { PageUtils } from '@wordpress/e2e-test-utils-playwright';
import { BlockNoteUtils } from './block-notes-utils';

const test = baseTest.extend< {
	blockNoteUtils: InstanceType< typeof BlockNoteUtils >;
} >( {
	blockNoteUtils: async ( { page, editor, pageUtils }, use ) => {
		await use( new BlockNoteUtils( { page, editor, pageUtils } ) );
	},
} );

function getFloatingNotes( page: Page ) {
	return page.getByRole( 'region', { name: 'Notes' } );
}

function getAllNotes( page: Page ) {
	return page.getByRole( 'region', { name: 'Editor settings' } );
}

function getAnnouncements( page: Page ) {
	return page.locator( '#a11y-speak-polite' );
}

async function expectFocusNotOnBody( page: Page ) {
	await expect
		.poll( () =>
			page.evaluate( () => {
				const active = document.activeElement;
				const iframe = document.querySelector< HTMLIFrameElement >(
					'iframe[name="editor-canvas"]'
				);
				const iframeActive = iframe?.contentDocument?.activeElement;
				return (
					!! active &&
					active !== document.body &&
					( active !== iframe ||
						( !! iframeActive &&
							iframeActive !== iframe?.contentDocument?.body ) )
				);
			} )
		)
		.toBe( true );
}

async function openCommandPalette(
	page: Page,
	pageUtils: PageUtils,
	query?: string
) {
	await pageUtils.pressKeys( 'primary+k' );
	const input = page.getByRole( 'combobox', {
		name: 'Search commands and settings',
	} );
	await expect( input ).toBeFocused();
	if ( query ) {
		await input.fill( query );
	}
	return page.getByRole( 'listbox', { name: 'Command suggestions' } );
}

async function runCommand( page: Page, pageUtils: PageUtils, name: string ) {
	const list = await openCommandPalette( page, pageUtils, name );
	await list.getByRole( 'option', { name } ).click();
	await expect( list ).toBeHidden();
}

test.describe( 'Block Notes: commands and keyboard shortcut', () => {
	test.use( { viewport: { width: 1440, height: 900 } } );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllComments( 'note' );
		await requestUtils.resetPreferences();
	} );

	test( 'controls notes display modes and All notes via Command Palette with announcements and focus restoration', async ( {
		editor,
		page,
		pageUtils,
		blockNoteUtils,
	} ) => {
		await blockNoteUtils.insertBlockWithNote( {
			content: 'Testing notes commands',
			note: 'Command palette note',
		} );

		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		const thread = getFloatingNotes( page ).getByRole( 'treeitem', {
			name: 'Note: Command palette note',
		} );
		const noteContent = thread.getByText( 'Command palette note' );
		const allNotesHeading = getAllNotes( page ).getByRole( 'heading', {
			name: 'All notes',
		} );
		const announcements = getAnnouncements( page );

		// In full mode, Expand notes is omitted and Minimize/Hide/Show all are available.
		const fullList = await openCommandPalette( page, pageUtils, 'notes' );
		await expect(
			fullList.getByRole( 'option', { name: 'Expand notes' } )
		).toBeHidden();
		await expect(
			fullList.getByRole( 'option', { name: 'Minimize notes' } )
		).toBeVisible();
		await expect(
			fullList.getByRole( 'option', { name: 'Hide notes' } )
		).toBeVisible();
		await expect(
			fullList.getByRole( 'option', { name: 'Show all notes' } )
		).toBeVisible();
		await page.keyboard.press( 'Escape' );

		// Invoke Hide notes from inside the floating note thread, focus restores to the block.
		await thread.focus();
		await expect( thread ).toBeFocused();
		await runCommand( page, pageUtils, 'Hide notes' );
		await expect( thread ).toBeHidden();
		await expect( announcements ).toHaveText( 'Notes hidden.' );
		await expect( paragraph ).toBeFocused();

		// Switch to Minimize notes and deselect so content collapses.
		await runCommand( page, pageUtils, 'Minimize notes' );
		await expect( announcements ).toHaveText( 'Notes minimized.' );
		await blockNoteUtils.deselect();
		await expect( thread ).toBeVisible();
		await expect( noteContent ).toBeHidden();

		// Switch back to Expand notes.
		await runCommand( page, pageUtils, 'Expand notes' );
		await expect( announcements ).toHaveText( 'Notes expanded.' );
		await expect( noteContent ).toBeVisible();

		// Open All notes via Command Palette, focus moves into the sidebar.
		await paragraph.click();
		await runCommand( page, pageUtils, 'Show all notes' );
		await expect( allNotesHeading ).toBeVisible();
		await expect( getFloatingNotes( page ) ).toBeHidden();
		await expect( announcements ).toHaveText( 'All notes panel opened.' );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const sidebar = document.getElementById(
						'edit-post:collab-history-sidebar'
					);
					return !! sidebar?.contains( document.activeElement );
				} )
			)
			.toBe( true );

		// Hide all notes from inside All notes; focus restores to the block (not body).
		await runCommand( page, pageUtils, 'Hide all notes' );
		await expect( allNotesHeading ).toBeHidden();
		await expect( announcements ).toHaveText( 'All notes panel closed.' );
		await expect( paragraph ).toBeFocused();

		// On a narrow canvas with Settings open, Expand notes is filtered out.
		await editor.openDocumentSettingsSidebar();
		await page.setViewportSize( { width: 1100, height: 900 } );
		const narrowList = await openCommandPalette( page, pageUtils, 'notes' );
		await expect(
			narrowList.getByRole( 'option', { name: 'Expand notes' } )
		).toBeHidden();
		await expect(
			narrowList.getByRole( 'option', { name: 'Hide notes' } )
		).toBeVisible();
		await page.keyboard.press( 'Escape' );
	} );

	test( 'cycles display modes with primaryShift+. and preserves focus', async ( {
		editor,
		page,
		pageUtils,
		blockNoteUtils,
	} ) => {
		await blockNoteUtils.insertBlockWithNote( {
			content: 'Shortcut cycle block',
			note: 'Shortcut cycle note',
		} );

		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		const thread = getFloatingNotes( page ).getByRole( 'treeitem', {
			name: 'Note: Shortcut cycle note',
		} );
		const noteContent = thread.getByText( 'Shortcut cycle note' );
		const allNotesHeading = getAllNotes( page ).getByRole( 'heading', {
			name: 'All notes',
		} );
		const announcements = getAnnouncements( page );

		// Keep focus on the block while cycling full -> hidden -> minimized -> full.
		await paragraph.click();
		await expect( paragraph ).toBeFocused();

		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect( thread ).toBeHidden();
		await expect( announcements ).toHaveText( 'Notes hidden.' );
		await expect( paragraph ).toBeFocused();

		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect( announcements ).toHaveText( 'Notes minimized.' );
		await blockNoteUtils.deselect();
		await expect( thread ).toBeVisible();
		await expect( noteContent ).toBeHidden();

		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect( announcements ).toHaveText( 'Notes expanded.' );
		await expect( noteContent ).toBeVisible();

		// Pressing primaryShift+. from inside a floating note when no block is selected does not drop focus to body.
		await blockNoteUtils.deselect();
		await thread.focus();
		await expect( thread ).toBeFocused();
		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect( thread ).toBeHidden();
		await expect( announcements ).toHaveText( 'Notes hidden.' );
		await expectFocusNotOnBody( page );

		// Closing All notes via Command Palette with no block selected does not drop focus to body.
		await runCommand( page, pageUtils, 'Show all notes' );
		await expect( allNotesHeading ).toBeVisible();
		await runCommand( page, pageUtils, 'Hide all notes' );
		await expect( allNotesHeading ).toBeHidden();
		await expectFocusNotOnBody( page );

		// Restore full mode, then verify pressing primaryShift+. from inside a floating note hides and restores focus to the block.
		await runCommand( page, pageUtils, 'Expand notes' );
		await expect( noteContent ).toBeVisible();
		await paragraph.click();
		await thread.focus();
		await expect( thread ).toBeFocused();
		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect( thread ).toBeHidden();
		await expect( announcements ).toHaveText( 'Notes hidden.' );
		await expect( paragraph ).toBeFocused();

		// Reset to full, then verify closing All notes via primaryShift+. hides notes and restores focus.
		await pageUtils.pressKeys( 'primaryShift+.' );
		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect( noteContent ).toBeVisible();

		await blockNoteUtils.clickNotesMenuItem( 'Show all notes' );
		await expect( allNotesHeading ).toBeVisible();
		await getAllNotes( page )
			.getByRole( 'button', { name: 'Close Notes' } )
			.focus();
		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect( allNotesHeading ).toBeHidden();
		await expect( thread ).toBeHidden();
		await expect( announcements ).toHaveText( 'Notes hidden.' );
		await expect( paragraph ).toBeFocused();

		// Narrow canvas with Settings open cycles 2-state minimized <-> hidden.
		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect( announcements ).toHaveText( 'Notes minimized.' );
		await editor.openDocumentSettingsSidebar();
		await page.setViewportSize( { width: 1100, height: 900 } );

		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect( thread ).toBeHidden();
		await expect( announcements ).toHaveText( 'Notes hidden.' );

		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect( announcements ).toHaveText( 'Notes minimized.' );
		await expect( thread ).toBeVisible();
	} );

	test( 'toggles All notes on small viewports without overwriting display mode preference', async ( {
		editor,
		page,
		pageUtils,
		blockNoteUtils,
	} ) => {
		await blockNoteUtils.insertBlockWithNote( {
			content: 'Small viewport block',
			note: 'Small viewport note',
		} );
		const paragraph = editor.canvas.getByRole( 'document', {
			name: 'Block: Paragraph',
		} );
		const allNotesHeading = getAllNotes( page ).getByRole( 'heading', {
			name: 'All notes',
		} );
		const announcements = getAnnouncements( page );

		await page.setViewportSize( { width: 600, height: 900 } );
		await paragraph.click();

		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect( allNotesHeading ).toBeVisible();
		await expect( announcements ).toHaveText( 'All notes panel opened.' );
		await expect
			.poll( () =>
				page.evaluate( () => {
					const sidebar = document.getElementById(
						'edit-post:collab-history-sidebar'
					);
					return !! sidebar?.contains( document.activeElement );
				} )
			)
			.toBe( true );

		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect( allNotesHeading ).toBeHidden();
		await expect( announcements ).toHaveText( 'All notes panel closed.' );
		await expect( paragraph ).toBeFocused();

		// Confirm desktop display mode preference was not overwritten to 'hidden'.
		const displayMode = await page.evaluate( () =>
			window.wp.data
				.select( 'core/preferences' )
				.get( 'core', 'notesDisplayMode' )
		);
		expect( displayMode ).not.toBe( 'hidden' );
	} );
} );

test.describe( 'Block Notes: commands in Zoom out', () => {
	test.use( { viewport: { width: 1440, height: 900 } } );

	test.beforeAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyfive' );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllComments( 'note' );
		await requestUtils.resetPreferences();
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'filters out floating display mode commands in zoom out', async ( {
		page,
		pageUtils,
		blockNoteUtils,
	} ) => {
		await blockNoteUtils.insertBlockWithNote( {
			content: 'Zoom out command block',
			note: 'Zoom out command note',
		} );
		// Zoom out needs the template shown.
		await page.evaluate( () =>
			window.wp.data
				.dispatch( 'core/editor' )
				.setRenderingMode( 'template-locked' )
		);
		await page
			.getByRole( 'region', { name: 'Editor top bar' } )
			.getByRole( 'button', { name: 'Zoom Out' } )
			.click();

		await expect(
			getFloatingNotes( page ).getByRole( 'treeitem', {
				name: 'Note: Zoom out command note',
			} )
		).toBeHidden();

		const zoomList = await openCommandPalette( page, pageUtils, 'notes' );
		await expect(
			zoomList.getByRole( 'option', { name: 'Expand notes' } )
		).toBeHidden();
		await expect(
			zoomList.getByRole( 'option', { name: 'Minimize notes' } )
		).toBeHidden();
		await expect(
			zoomList.getByRole( 'option', { name: 'Hide notes' } )
		).toBeHidden();
		await expect(
			zoomList.getByRole( 'option', { name: 'Show all notes' } )
		).toBeVisible();
	} );
} );

test.describe( 'Block Notes: unsupported post type', () => {
	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllBlocks();
	} );

	test( 'does not register Notes commands or shortcut on post types without editor.notes support', async ( {
		admin,
		editor,
		page,
		pageUtils,
		requestUtils,
	} ) => {
		const pattern = ( await requestUtils.createBlock( {
			title: 'Pattern without notes support',
			content:
				'<!-- wp:paragraph --><p>Pattern content</p><!-- /wp:paragraph -->',
			status: 'publish',
		} ) ) as { id: number };
		await admin.editPost( pattern.id );
		await expect(
			editor.canvas.getByText( 'Pattern content', { exact: true } )
		).toBeVisible();

		// Confirm the wp_block post type entity has loaded and lacks editor.notes support.
		await expect
			.poll( () =>
				page.evaluate(
					() =>
						!! window.wp.data
							.select( 'core' )
							.getPostType( 'wp_block' )
				)
			)
			.toBe( true );
		const supportsNotes = await page.evaluate( () => {
			const editorSupports = window.wp.data
				.select( 'core' )
				.getPostType( 'wp_block' )?.supports?.editor;
			if ( Array.isArray( editorSupports ) ) {
				return editorSupports.some( ( item ) => !! item?.notes );
			}
			return !! editorSupports?.notes;
		} );
		expect( supportsNotes ).toBe( false );

		// Shortcut should not appear in Keyboard shortcuts modal.
		await pageUtils.pressKeys( 'access+h' );
		const helpDialog = page.getByRole( 'dialog', {
			name: 'Keyboard shortcuts',
		} );
		await expect( helpDialog ).toBeVisible();
		await expect(
			helpDialog.getByText( 'Show or hide the Notes panel.' )
		).toBeHidden();
		await page.keyboard.press( 'Escape' );
		await expect( helpDialog ).toBeHidden();

		// Notes commands should not appear in Command Palette.
		const list = await openCommandPalette( page, pageUtils, 'notes' );
		await expect(
			list.getByRole( 'option', {
				name: /(Expand|Minimize|Hide) notes|(Show|Hide) all notes/,
			} )
		).toBeHidden();
		await page.keyboard.press( 'Escape' );
		await expect( list ).toBeHidden();

		// Pressing primaryShift+. should not open All notes.
		await pageUtils.pressKeys( 'primaryShift+.' );
		await expect(
			getAllNotes( page ).getByRole( 'heading', { name: 'All notes' } )
		).toBeHidden();
	} );
} );
