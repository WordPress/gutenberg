import type { Page } from '@playwright/test';
import { test, expect } from '@wordpress/e2e-test-utils-playwright';
import type { Admin } from '@wordpress/e2e-test-utils-playwright';

async function getOptionsValues( selector: string, admin: Admin, page: Page ) {
	await admin.visitAdminPage( 'options.php' );
	return page.evaluate( ( theSelector ) => {
		const inputs = Array.from(
			document.querySelectorAll< HTMLInputElement >( theSelector )
		);
		return inputs.reduce( ( memo: Record< string, string >, input ) => {
			memo[ input.id ] = input.value;
			return memo;
		}, {} );
	}, selector );
}

// It might make sense to include a similar test in WP core (or move this one over).
// See discussion here: https://github.com/WordPress/gutenberg/pull/32797#issuecomment-864192088.
test.describe( 'Settings', () => {
	test( 'Regression: updating a specific option will only change its value and will not corrupt others', async ( {
		page,
		admin,
	} ) => {
		// We won't select the option that we updated and will also remove some
		// _transient options that seem to change at every update, and the
		// rewrite rules, which WordPress generates on a later request.
		const optionsInputsSelector =
			'form#all-options table.form-table input:not([id*="_transient"]):not([id="blogdescription"]):not([id="rewrite_rules"])';
		const optionsBefore = await getOptionsValues(
			optionsInputsSelector,
			admin,
			page
		);

		await admin.visitAdminPage( 'options-general.php' );
		const taglineField = page.getByRole( 'textbox', { name: 'Tagline' } );
		const originalTagline = await taglineField.inputValue();
		await taglineField.fill( 'Just another Gutenberg site' );
		await page.getByRole( 'button', { name: 'Save Changes' } ).click();

		const optionsAfter = await getOptionsValues(
			optionsInputsSelector,
			admin,
			page
		);

		Object.entries( optionsBefore ).forEach( ( optionBefore ) => {
			const [ id ] = optionBefore;
			const optionAfter = [ id, optionsAfter[ id ] ];
			expect( optionAfter ).toStrictEqual( optionBefore );
		} );

		// Restore the tagline: other tests render it through the site
		// tagline block, and the changed value would leak into them.
		await admin.visitAdminPage( 'options-general.php' );
		await taglineField.fill( originalTagline );
		await page.getByRole( 'button', { name: 'Save Changes' } ).click();
	} );
} );
