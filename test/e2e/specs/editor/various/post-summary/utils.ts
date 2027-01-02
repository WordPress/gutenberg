import type { Page } from '@playwright/test';
import { expect } from '@wordpress/e2e-test-utils-playwright';
import type { Admin, Editor } from '@wordpress/e2e-test-utils-playwright';

interface EditorContext {
	name: string;
	open: (
		fixtures: { admin: Admin },
		entity: { postId: number; postType: string }
	) => Promise< void >;
	save: ( fixtures: { editor: Editor; page: Page } ) => Promise< void >;
}

interface PublishDate {
	year: number;
	month: number;
	day: number;
	hours: number;
	minutes: number;
}

/*
 * The DataForm summary is rendered by the same `editor` package component in
 * every editor, so specs parametrize over the contexts, which differ only in
 * how an entity is opened and saved.
 */
export const EDITOR_CONTEXTS: EditorContext[] = [
	{
		name: 'post editor',
		open: async ( { admin }, { postId } ) => {
			await admin.editPost( postId );
		},
		save: async ( { page } ) => {
			await page
				.getByRole( 'region', { name: 'Editor top bar' } )
				.getByRole( 'button', { name: 'Save', exact: true } )
				.click();
			await page
				.getByRole( 'button', { name: 'Dismiss this notice' } )
				.getByText( /(updated|published)\./ )
				.first()
				.waitFor();
		},
	},
	{
		name: 'site editor',
		open: async ( { admin }, { postId, postType } ) => {
			await admin.visitSiteEditor( {
				postId,
				postType,
				canvas: 'edit',
			} );
		},
		save: async ( { editor } ) => {
			await editor.saveSiteEditorEntities( {
				isOnlyCurrentEntityDirty: true,
			} );
		},
	},
];

/**
 * Opens the settings sidebar on the summary panel and returns its locator.
 *
 * @param config
 * @param config.editor Editor fixture.
 * @param config.page   Playwright page.
 * @param config.tab    Settings sidebar tab holding the summary,
 *                      when it is not the initially selected one.
 * @return The `.editor-post-summary` locator.
 */
export async function openPostSummary( {
	editor,
	page,
	tab,
}: {
	editor: Editor;
	page: Page;
	tab?: string;
} ) {
	await editor.openDocumentSettingsSidebar();

	if ( tab ) {
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'tab', { name: tab } )
			.click();
	}

	const summary = page.locator( '.editor-post-summary' );
	await expect( summary ).toBeVisible();

	return summary;
}

/**
 * Picks a publish date in the open date control's date and time picker.
 *
 * The test site uses a 12-hour time format, so the picker has an AM/PM toggle.
 *
 * @param page         Playwright page.
 * @param date
 * @param date.year    Full year.
 * @param date.month   Month, from 1 to 12.
 * @param date.day     Day of the month.
 * @param date.hours   Hours, from 0 to 23.
 * @param date.minutes Minutes.
 */
export async function setPublishDate(
	page: Page,
	{ year, month, day, hours, minutes }: PublishDate
) {
	// The number fields change on Enter, so each one is committed in turn.
	const fillNumber = async ( name: string, value: number ) => {
		const input = page.getByRole( 'spinbutton', { name } );
		await input.fill( String( value ) );
		await input.press( 'Enter' );
	};

	await fillNumber( 'Year', year );
	// The month comes before the day, which can't exceed the month's length.
	const monthName = new Intl.DateTimeFormat( 'en-US', {
		month: 'long',
		timeZone: 'UTC',
	} ).format( Date.UTC( year, month - 1 ) );
	await page.getByRole( 'combobox', { name: 'Month' } ).click();
	await page.getByRole( 'option', { name: monthName, exact: true } ).click();
	await fillNumber( 'Day', day );
	await fillNumber( 'Hours', hours % 12 || 12 );
	await fillNumber( 'Minutes', minutes );
	await page.getByRole( 'radio', { name: hours < 12 ? 'AM' : 'PM' } ).click();
}
