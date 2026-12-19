import { test, expect } from '@wordpress/e2e-test-utils-playwright';

test.describe( 'Login/out', () => {
	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'previews the login form in the editor when "Display login as form" is on', async ( {
		admin,
		editor,
		page,
	} ) => {
		await admin.createNewPost();
		await editor.insertBlock( { name: 'core/loginout' } );
		await editor.openDocumentSettingsSidebar();

		const block = editor.canvas.getByRole( 'document', {
			name: 'Block: Login/out',
		} );
		await expect(
			block.getByRole( 'link', { name: 'Log out' } )
		).toBeVisible();
		await expect( block ).toHaveClass( /\blogged-in\b/ );

		const formToggle = page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'checkbox', { name: 'Display login as form' } );
		await formToggle.check();

		// Logged-out visitors see the form, so the editor previews it.
		await expect(
			block.getByRole( 'link', { name: 'Log out' } )
		).toBeHidden();
		await expect(
			block.getByRole( 'textbox', { name: 'Username or Email Address' } )
		).toHaveAttribute( 'readonly', '' );
		await expect( block.getByLabel( 'Password' ) ).toHaveAttribute(
			'readonly',
			''
		);
		await expect(
			block.getByRole( 'checkbox', { name: 'Remember Me' } )
		).toBeVisible();
		await expect(
			block.getByRole( 'button', { name: 'Log In' } )
		).toHaveAttribute( 'aria-disabled', 'true' );
		await expect( block ).toHaveClass( /\blogged-out\b/ );
		await expect( block ).toHaveClass( /\bhas-login-form\b/ );

		// The form preview can't be filled in.
		await block
			.getByRole( 'textbox', { name: 'Username or Email Address' } )
			.click();
		await page.keyboard.type( 'admin' );
		await expect(
			block.getByRole( 'textbox', { name: 'Username or Email Address' } )
		).toHaveValue( '' );

		await formToggle.uncheck();
		await expect(
			block.getByRole( 'link', { name: 'Log out' } )
		).toBeVisible();
		await expect(
			block.getByRole( 'button', { name: 'Log In' } )
		).toBeHidden();
	} );

	test( 'styles the login form button like the front end in block and classic themes', async ( {
		admin,
		editor,
		requestUtils,
	} ) => {
		const buttonFor = async () => {
			await admin.createNewPost();
			await editor.insertBlock( {
				name: 'core/loginout',
				attributes: { displayLoginAsForm: true },
			} );
			return editor.canvas
				.getByRole( 'document', { name: 'Block: Login/out' } )
				.getByRole( 'button', { name: 'Log In' } );
		};

		// Classic themes keep the default login form button classes.
		const classicButton = await buttonFor();
		await expect( classicButton ).toHaveClass( /\bbutton-primary\b/ );
		await expect( classicButton ).not.toHaveClass(
			/\bwp-element-button\b/
		);

		// Block themes also get the button element classes, as on the front end.
		await requestUtils.activateTheme( 'emptytheme' );
		const blockThemeButton = await buttonFor();
		await expect( blockThemeButton ).toHaveClass(
			/\bwp-block-button__link\b/
		);
		await expect( blockThemeButton ).toHaveClass( /\bwp-element-button\b/ );
	} );
} );
