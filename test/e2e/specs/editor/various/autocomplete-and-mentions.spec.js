const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

const userList = [
	{
		username: 'testuser',
		firstName: 'Jane',
		lastName: 'Doe',
		password: 'iLoVeE2EtEsTs',
	},
	{
		username: 'yourfather',
		firstName: 'Darth',
		lastName: 'Vader',
		password: 'padme123',
	},
	{
		username: 'mockingjay',
		firstName: 'Katniss',
		lastName: 'Everdeen',
		password: 'district12forlyfe',
	},
	{
		username: 'ringbearer',
		firstName: 'Frodo',
		lastName: 'Baggins',
		password: 'ep1cburgl@r',
	},
	{
		username: 'thebetterhobbit',
		firstName: 'Bilbo',
		lastName: 'Baggins',
		password: 'lostwithouts@m',
	},
	{
		username: 'makeitso',
		firstName: 'Jean-Luc',
		lastName: 'Picard',
		password: 'engagE!1',
	},
	{
		username: 'buddytheelf',
		firstName: 'Buddy',
		lastName: 'Elf',
		password: 'sm1lingsmyfavorite',
	},
	{
		username: 'thescribe',
		firstName: 'შოთა',
		lastName: 'რუსთაველი',
		password: 'n0nl@t1nName',
	},
];

test.describe( 'Autocomplete (@firefox, @webkit)', () => {
	test.beforeAll( async ( { requestUtils } ) => {
		// Failures are ignored: a user left over from a previous attempt is
		// valid test data, and a missing one fails the tests that need it.
		await Promise.allSettled(
			userList.map( ( user ) =>
				requestUtils.createUser( {
					email: `${ user.username }@example.com`,
					...user,
				} )
			)
		);
		await requestUtils.activateTheme( 'emptytheme' );
		await requestUtils.activatePlugin( 'gutenberg-test-autocompleter' );
	} );

	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test.afterAll( async ( { requestUtils } ) => {
		await requestUtils.deleteAllUsers();
		await requestUtils.deactivatePlugin( 'gutenberg-test-autocompleter' );
		await requestUtils.activateTheme( 'twentytwentyone' );
	} );

	test( 'should highlight the search term in the results', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();

		// The name of an option is not affected by the highlight.
		await page.keyboard.type( '/pre' );
		await expect(
			page
				.getByRole( 'option', { name: 'Preformatted', exact: true } )
				.locator( 'mark' )
		).toHaveText( 'Pre' );

		// Matches both the name and the username.
		await page.keyboard.press( 'Escape' );
		for ( let i = 0; i < 4; i++ ) {
			await page.keyboard.press( 'Backspace' );
		}
		await page.keyboard.type( '@buddy' );
		await expect(
			page
				.getByRole( 'option', { name: 'Buddy Elf buddytheelf' } )
				.locator( 'mark' )
		).toHaveText( [ 'Buddy', 'buddy' ] );

		// A block that matches by its keywords has nothing to highlight.
		await page.getByRole( 'button', { name: 'Block Inserter' } ).click();
		const library = page.getByRole( 'region', { name: 'Block Library' } );
		await library.getByRole( 'searchbox' ).fill( 'photo' );
		const image = library.getByRole( 'option', {
			name: 'Image',
			exact: true,
		} );
		await expect( image ).toBeVisible();
		await expect( image.locator( 'mark' ) ).toHaveCount( 0 );

		await library.getByRole( 'searchbox' ).fill( 'ima' );
		await expect( image.locator( 'mark' ) ).toHaveText( 'Ima' );
		await expect( image.locator( 'mark' ) ).toHaveCSS(
			'font-weight',
			'600'
		);
		await expect( image.getByText( 'Image' ) ).toHaveCSS(
			'font-weight',
			'400'
		);
	} );

	[
		[ 'User Mention', 'mention' ],
		[ 'Custom Completer', 'option' ],
	].forEach( ( completerAndOptionType ) => {
		const [ completer, type ] = completerAndOptionType;

		if ( type === 'mention' ) {
			test( `${ completer }: should not trigger ${ type } when the immediately preceding character is not a space`, async ( {
				page,
				editor,
			} ) => {
				await editor.canvas
					.getByRole( 'document', { name: 'Add default block' } )
					.click();
				await page.keyboard.type( 'email@da' );

				// Allow time for the autocomplete trigger effects to settle.
				// eslint-disable-next-line no-restricted-syntax, playwright/no-wait-for-timeout
				await page.waitForTimeout( 100 );
				await expect( page.getByRole( 'listbox' ) ).toBeHidden();

				// Enter must break the line rather than accept a completion.
				await page.keyboard.press( 'Enter' );
				await expect.poll( editor.getEditedPostContent )
					.toBe( `<!-- wp:paragraph -->
<p>email@da</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p></p>
<!-- /wp:paragraph -->` );
			} );
		}

		test( `${ completer }: should insert ${ type }`, async ( {
			page,
			editor,
		} ) => {
			// Set up test data for each case
			const testData = {};
			if ( type === 'mention' ) {
				testData.triggerString = 'I am @da';
				testData.optionText = 'Darth Vader yourfather';
				testData.snapshot = `<!-- wp:paragraph -->
<p>I am @yourfather.</p>
<!-- /wp:paragraph -->`;
			} else if ( type === 'option' ) {
				testData.triggerString = 'I like ~s';
				testData.optionText = '🍓 Strawberry';
				testData.snapshot = `<!-- wp:paragraph -->
<p>I like 🍓.</p>
<!-- /wp:paragraph -->`;
			}

			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type( testData.triggerString );
			await expect(
				page.locator( `role=option[name="${ testData.optionText }"i]` )
			).toBeVisible();
			const ariaOwns = await editor.canvas
				.locator( ':root' )
				.evaluate( () => {
					return document.activeElement.getAttribute( 'aria-owns' );
				} );
			const ariaControls = await editor.canvas
				.locator( ':root' )
				.evaluate( () => {
					return document.activeElement.getAttribute(
						'aria-controls'
					);
				} );
			const ariaActiveDescendant = await editor.canvas
				.locator( ':root' )
				.evaluate( () => {
					return document.activeElement.getAttribute(
						'aria-activedescendant'
					);
				} );
			// Ensure `aria-owns` and `aria-controls` are part of the same
			// document and ensure the selected option is equal to the active
			// descendant.
			await expect(
				editor.canvas.locator( `#${ ariaOwns } [aria-selected="true"]` )
			).toHaveAttribute( 'id', ariaActiveDescendant );
			await expect(
				editor.canvas.locator(
					`#${ ariaControls } [aria-selected="true"]`
				)
			).toHaveAttribute( 'id', ariaActiveDescendant );
			await page.keyboard.press( 'Enter' );
			await page.keyboard.type( '.' );

			await expect
				.poll( editor.getEditedPostContent )
				.toBe( testData.snapshot );
		} );

		test( `${ completer }: should insert ${ type } between two other words`, async ( {
			page,
			editor,
			pageUtils,
		} ) => {
			const testData = {};
			if ( type === 'mention' ) {
				testData.triggerString = '@j';
				testData.optionText = 'Jane Doe testuser';
				testData.snapshot = `<!-- wp:paragraph -->
<p>Stuck in the middle with @testuser you.</p>
<!-- /wp:paragraph -->`;
			} else if ( type === 'option' ) {
				testData.triggerString = 'a ~m';
				testData.optionText = '🥭 Mango';
				testData.snapshot = `<!-- wp:paragraph -->
<p>Stuck in the middle with a 🥭 you.</p>
<!-- /wp:paragraph -->`;
			}

			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type( 'Stuck in the middle with you.' );
			await pageUtils.pressKeys( 'ArrowLeft', { times: 'you.'.length } );
			await page.keyboard.type( testData.triggerString );
			await expect(
				page.getByRole( 'option', {
					name: testData.optionText,
					selected: true,
				} )
			).toBeVisible();
			await page.keyboard.press( 'Enter' );
			await page.keyboard.type( ' ' );
			await expect
				.poll( editor.getEditedPostContent )
				.toBe( testData.snapshot );
		} );

		test( `${ completer }: should insert two subsequent ${ type }s`, async ( {
			page,
			editor,
		} ) => {
			const testData = {};
			if ( type === 'mention' ) {
				testData.firstTriggerString =
					'The two greatest hobbits, in order: @bi';
				testData.secondTriggerString = ' @fr';
				testData.firstOptionText = 'Bilbo Baggins thebetterhobbit';
				testData.secondOptionText = 'Frodo Baggins ringbearer';
				testData.snapshot = `<!-- wp:paragraph -->
<p>The two greatest hobbits, in order: @thebetterhobbit @ringbearer.</p>
<!-- /wp:paragraph -->`;
			} else if ( type === 'option' ) {
				testData.firstTriggerString = 'An awesome combination: ~m';
				testData.secondTriggerString = ' ~b';
				testData.firstOptionText = '🥭 Mango';
				testData.secondOptionText = '🫐 Blueberry';
				testData.snapshot = `<!-- wp:paragraph -->
<p>An awesome combination: 🥭 🫐.</p>
<!-- /wp:paragraph -->`;
			}

			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type( testData.firstTriggerString );
			await expect(
				page.getByRole( 'option', {
					name: testData.firstOptionText,
					selected: true,
				} )
			).toBeVisible();
			await page.keyboard.press( 'Enter' );
			await page.keyboard.type( testData.secondTriggerString );
			await expect(
				page.getByRole( 'option', {
					name: testData.secondOptionText,
					selected: true,
				} )
			).toBeVisible();
			await page.keyboard.press( 'Enter' );
			await page.keyboard.type( '.' );
			await expect
				.poll( editor.getEditedPostContent )
				.toBe( testData.snapshot );
		} );

		test( `${ completer }: should allow ${ type } selection via click event`, async ( {
			page,
			editor,
		} ) => {
			const testData = {};
			if ( type === 'mention' ) {
				testData.triggerString = '@';
				testData.optionText = 'Katniss Everdeen mockingjay';
				testData.snapshot = `<!-- wp:paragraph -->
<p>@mockingjay</p>
<!-- /wp:paragraph -->`;
			} else if ( type === 'option' ) {
				testData.triggerString = '~';
				testData.optionText = '🍓 Strawberry';
				testData.snapshot = `<!-- wp:paragraph -->
<p>🍓</p>
<!-- /wp:paragraph -->`;
			}

			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type( testData.triggerString );
			await page
				.getByRole( 'option', {
					name: testData.optionText,
				} )
				.click();

			await expect
				.poll( editor.getEditedPostContent )
				.toBe( testData.snapshot );
		} );

		test( `${ completer }: should allow ${ type } selection via keypress event`, async ( {
			page,
			editor,
			pageUtils,
		} ) => {
			const testData = {};
			// Jean-Luc is the target because user mentions will be listed alphabetically by first + last name
			// This may seem off by one, but that's only because the test site adds an `admin` user that ends up at the top of the list
			// 🍒 is the target because options are listed in the order they appear in the custom completer
			if ( type === 'mention' ) {
				testData.triggerString = '@';
				testData.optionText = 'Jean-Luc Picard makeitso';
				testData.snapshot = `<!-- wp:paragraph -->
<p>@makeitso</p>
<!-- /wp:paragraph -->`;
			} else if ( type === 'option' ) {
				testData.triggerString = '~';
				testData.optionText = '🍒 Cherry';
				testData.snapshot = `<!-- wp:paragraph -->
<p>🍒</p>
<!-- /wp:paragraph -->`;
			}

			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type( testData.triggerString );
			await expect(
				page.locator( `role=option[name="${ testData.optionText }"i]` )
			).toBeVisible();
			await pageUtils.pressKeys( 'ArrowDown', { times: 6 } );
			await page.keyboard.press( 'Enter' );

			await expect
				.poll( editor.getEditedPostContent )
				.toBe( testData.snapshot );
		} );

		test( `${ completer }: should cancel ${ type } selection via \`Escape\` keypress event`, async ( {
			page,
			editor,
		} ) => {
			const testData = {};
			if ( type === 'mention' ) {
				testData.triggerString = 'My name is @j';
				testData.optionText = 'Jane Doe testuser';
				testData.postCompleterInput = ' ...a secret.';
				testData.snapshot = `<!-- wp:paragraph -->
<p>My name is @j ...a secret.</p>
<!-- /wp:paragraph -->`;
			} else if ( type === 'option' ) {
				testData.triggerString = 'My favorite fruit is ~a';
				testData.optionText = '🍎 Apple';
				testData.postCompleterInput =
					" ...no I changed my mind. It's mango.";
				testData.snapshot = `<!-- wp:paragraph -->
<p>My favorite fruit is ~a ...no I changed my mind. It's mango.</p>
<!-- /wp:paragraph -->`;
			}

			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();
			await page.keyboard.type( testData.triggerString );
			await expect(
				page.locator( `role=option[name="${ testData.optionText }"i]` )
			).toBeVisible();
			await page.keyboard.press( 'Escape' );
			await page.keyboard.type( testData.postCompleterInput );
			// The characters before `Escape` should remain (i.e. `~app`)
			await expect
				.poll( editor.getEditedPostContent )
				.toBe( testData.snapshot );
		} );

		// This test does not apply to user mentions, because they don't get disabled.
		if ( type !== 'mention' ) {
			test( `${ completer }: should not insert disabled ${ type }s`, async ( {
				page,
				editor,
			} ) => {
				await editor.canvas
					.locator( 'role=document[name="Add default block"i]' )
					.click();
				// The 'Grapes' option is disabled in our test plugin, so it should not insert the grapes emoji
				await page.keyboard.type( 'Sorry, we are all out of ~g' );
				await expect(
					page.getByRole( 'option', {
						name: '🍇 Grape',
						selected: true,
					} )
				).toBeVisible();
				await page.keyboard.press( 'Enter' );
				await page.keyboard.type( ' grapes.' );
				await expect.poll( editor.getEditedPostContent )
					.toBe( `<!-- wp:paragraph -->
<p>Sorry, we are all out of ~g grapes.</p>
<!-- /wp:paragraph -->` );
			} );
		}

		test( `${ completer }: should allow newlines after multiple ${ type } completions`, async ( {
			page,
			editor,
		} ) => {
			const testData = {};
			if ( type === 'mention' ) {
				testData.triggerString = '@bu';
				testData.optionText = 'Buddy Elf buddytheelf';
				testData.snapshot = `<!-- wp:paragraph -->
<p>@buddytheelf test</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>@buddytheelf test</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>@buddytheelf test</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>@buddytheelf test</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p></p>
<!-- /wp:paragraph -->`;
			} else if ( type === 'option' ) {
				testData.triggerString = '~b';
				testData.optionText = '🫐 Blueberry';
				testData.snapshot = `<!-- wp:paragraph -->
<p>🫐 test</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>🫐 test</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>🫐 test</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>🫐 test</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p></p>
<!-- /wp:paragraph -->`;
			}

			await editor.canvas
				.locator( 'role=document[name="Add default block"i]' )
				.click();

			for ( let i = 0; i < 4; i++ ) {
				await page.keyboard.type( testData.triggerString );
				await expect(
					page.getByRole( 'option', {
						name: testData.optionText,
						selected: true,
					} )
				).toBeVisible();
				await page.keyboard.press( 'Enter' );
				await page.keyboard.type( ' test' );
				await page.keyboard.press( 'Enter' );
			}

			await expect
				.poll( editor.getEditedPostContent )
				.toBe( testData.snapshot );
		} );
	} );

	test( `should insert mention in a table block`, async ( {
		page,
		editor,
	} ) => {
		// Insert table block.
		await editor.insertBlock( { name: 'core/table' } );

		// Create the table.
		await editor.canvas
			.locator( 'role=button[name="Create Table"i]' )
			.click();

		// Select the first cell.
		await editor.canvas
			.locator( 'role=textbox[name="Body cell text"i] >> nth=0' )
			.click();

		// Type autocomplete text.
		await page.keyboard.type( '@j' );

		// Verify that option is selected.
		const selectedOption = page.getByRole( 'option', {
			name: 'Jane Doe',
			selected: true,
		} );
		await expect( selectedOption ).toBeVisible();

		// Insert the option.
		await selectedOption.click();

		// Verify it's been inserted.
		const snapshot = `<!-- wp:table -->
<figure class="wp-block-table"><table class="has-fixed-layout"><tbody><tr><td>@testuser</td><td></td></tr><tr><td></td><td></td></tr></tbody></table></figure>
<!-- /wp:table -->`;
		await expect.poll( editor.getEditedPostContent ).toBe( snapshot );
	} );

	// The following test concerns an infinite loop regression (https://github.com/WordPress/gutenberg/issues/41709).
	// When present, the regression will cause this test to time out.
	test( 'should insert elements from multiple completers in a single block', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();

		await page.keyboard.type( '@fr' );
		await expect(
			page.getByRole( 'option', {
				name: 'Frodo Baggins',
				selected: true,
			} )
		).toBeVisible();

		await page.keyboard.press( 'Enter' );
		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '@ringbearer' },
			},
		] );

		await page.keyboard.type( ' +bi' );
		await expect(
			page.getByRole( 'option', {
				name: 'Bilbo Baggins',
				selected: true,
			} )
		).toBeVisible();
		await page.keyboard.press( 'Enter' );

		await expect.poll( editor.getBlocks ).toMatchObject( [
			{
				name: 'core/paragraph',
				attributes: { content: '@ringbearer +thebetterhobbit' },
			},
		] );
	} );

	test( 'should hide UI when selection changes (by keyboard)', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '@fr' );
		await expect(
			page.locator( 'role=option', { hasText: 'Frodo Baggins' } )
		).toBeVisible();
		await page.keyboard.press( 'ArrowLeft' );
		await expect(
			page.locator( 'role=option', { hasText: 'Frodo Baggins' } )
		).toBeHidden();
	} );

	test( 'should hide UI when selection changes (by mouse)', async ( {
		page,
		editor,
		pageUtils,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '@' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( 'f' );
		await pageUtils.pressKeys( 'primary+b' );
		await page.keyboard.type( 'r' );
		await expect(
			page.locator( 'role=option', { hasText: 'Frodo Baggins' } )
		).toBeVisible();
		// Use the strong tag to move the selection by mouse within the mention.
		await editor.canvas
			.locator( '[data-type="core/paragraph"] strong' )
			.click();
		await expect(
			page.locator( 'role=option', { hasText: 'Frodo Baggins' } )
		).toBeHidden();
	} );

	test( 'should close the suggestions popover when tabbing out of the block', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '@fr' );
		await expect(
			page.getByRole( 'option', { name: 'Frodo Baggins' } )
		).toBeVisible();

		await page.keyboard.press( 'Tab' );

		await expect(
			page.getByRole( 'option', { name: 'Frodo Baggins' } )
		).toBeHidden();
	} );

	test( 'should close the suggestions popover when moving focus to another region', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( '@fr' );
		await expect(
			page.getByRole( 'option', { name: 'Frodo Baggins' } )
		).toBeVisible();

		await page.keyboard.press( 'Control+`' );

		await expect(
			page.getByRole( 'option', { name: 'Frodo Baggins' } )
		).toBeHidden();
	} );

	test( 'should allow speaking number of initial results', async ( {
		page,
		editor,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '/' );
		await expect(
			page.locator( `role=option[name="Image"i]` )
		).toBeVisible();
		// Get the assertive live region screen reader announcement.
		await expect(
			page.getByText(
				'Initial 9 results loaded. Type to filter all available results. Use up and down arrow keys to navigate.'
			)
		).toBeVisible();

		await page.keyboard.type( 'heading' );
		await expect(
			page.getByRole( 'option', { name: 'Heading', exact: true } )
		).toBeVisible();
		// Get the assertive live region screen reader announcement.
		await expect(
			page.getByText( 'use up and down arrow keys to navigate.' )
		).toBeVisible();
	} );

	// See: https://github.com/WordPress/gutenberg/issues/42925.
	test( 'should not re-trigger autocomplete after selecting a mention option', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		const mentionOption = page.getByRole( 'option', {
			name: 'Bilbo Baggins thebetterhobbit',
			selected: true,
		} );

		await page.keyboard.type( '@bi' );
		await expect( mentionOption ).toBeVisible();
		await page.keyboard.press( 'Enter' );

		// Verify the completion was inserted.
		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:paragraph -->
<p>@thebetterhobbit</p>
<!-- /wp:paragraph -->`
		);

		// Allow time for autocomplete re-trigger effects to settle.
		// eslint-disable-next-line no-restricted-syntax, playwright/no-wait-for-timeout
		await page.waitForTimeout( 100 );
		await expect( page.getByRole( 'listbox' ) ).toBeHidden();
	} );

	// See: https://github.com/WordPress/gutenberg/issues/77007.
	// TODO: Fixing this requires tracking multiple completions or a fresh-trigger model.
	test.fixme( 'should not re-trigger autocomplete after accepting a mention and changing text near it', async ( {
		editor,
		page,
		pageUtils,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();

		await page.keyboard.type( '@bi' );
		await expect(
			page.getByRole( 'option', {
				name: 'Bilbo Baggins thebetterhobbit',
				selected: true,
			} )
		).toBeVisible();
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '  ' );
		await page.keyboard.type( '@ad' );
		await expect(
			page.getByRole( 'option', {
				name: 'admin',
				selected: true,
			} )
		).toBeVisible();
		await page.keyboard.press( 'Enter' );

		// Verify the completion was inserted.
		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:paragraph -->
<p>@thebetterhobbit  @admin</p>
<!-- /wp:paragraph -->`
		);

		// Move cursor after second mention and make an edit to trigger selection change effects.
		await pageUtils.pressKeys( 'alt+ArrowLeft' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Backspace' );

		// Allow time for autocomplete re-trigger effects to settle.
		// eslint-disable-next-line no-restricted-syntax, playwright/no-wait-for-timeout
		await page.waitForTimeout( 100 );
		await expect( page.getByRole( 'listbox' ) ).toBeHidden();
	} );

	test( 'should re-trigger autocomplete for a new mention after completing one', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();

		await page.keyboard.type( '@bi' );
		await expect(
			page.getByRole( 'option', {
				name: 'Bilbo Baggins',
				selected: true,
			} )
		).toBeVisible();
		await page.keyboard.press( 'Enter' );

		// eslint-disable-next-line no-restricted-syntax, playwright/no-wait-for-timeout
		await page.waitForTimeout( 100 );
		await expect( page.getByRole( 'listbox' ) ).toBeHidden();

		// Type a new trigger — autocomplete should re-activate.
		await page.keyboard.type( ' @fr' );
		await expect(
			page.getByRole( 'option', {
				name: 'Frodo Baggins',
				selected: true,
			} )
		).toBeVisible();
		await page.keyboard.press( 'Enter' );

		await expect.poll( editor.getEditedPostContent ).toBe(
			`<!-- wp:paragraph -->
<p>@thebetterhobbit @ringbearer</p>
<!-- /wp:paragraph -->`
		);
	} );

	test( 'should dismiss autocomplete on Escape and not re-trigger on cursor movement', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();

		await page.keyboard.type( 'hello @fr' );
		await expect(
			page.getByRole( 'option', {
				name: 'Frodo Baggins',
				selected: true,
			} )
		).toBeVisible();

		// Dismiss via Escape.
		await page.keyboard.press( 'Escape' );
		await expect( page.getByRole( 'listbox' ) ).toBeHidden();

		// Move cursor around — popup should stay hidden.
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'ArrowRight' );

		// eslint-disable-next-line no-restricted-syntax, playwright/no-wait-for-timeout
		await page.waitForTimeout( 100 );
		await expect( page.getByRole( 'listbox' ) ).toBeHidden();
	} );

	test( 'should mirror the suggestions list reference onto the editing host', async ( {
		editor,
		page,
	} ) => {
		// The editing host, which `RichText` mirrors these attributes onto by
		// hand, only takes over once the block has a sibling.
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();
		await page.keyboard.type( 'A first paragraph.' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( 'hello @fr' );

		await expect(
			page.getByRole( 'option', {
				name: 'Frodo Baggins',
				selected: true,
			} )
		).toBeVisible();

		const editingHost = editor.canvas.getByRole( 'textbox', {
			name: 'Editor canvas',
		} );

		// The popover renders outside the canvas, so the list is mirrored back
		// into it — these IDs have to resolve in the host's own document.
		const listBoxId = await editor.canvas
			.getByRole( 'listbox' )
			.getAttribute( 'id' );
		const optionId = await editor.canvas
			.getByRole( 'option', { name: 'Frodo Baggins' } )
			.getAttribute( 'id' );

		await expect( editingHost ).toHaveAttribute(
			'aria-autocomplete',
			'list'
		);
		await expect( editingHost ).toHaveAttribute(
			'aria-haspopup',
			'listbox'
		);
		await expect( editingHost ).toHaveAttribute(
			'aria-controls',
			listBoxId
		);
		await expect( editingHost ).toHaveAttribute( 'aria-owns', listBoxId );
		await expect( editingHost ).toHaveAttribute(
			'aria-activedescendant',
			optionId
		);

		await page.keyboard.press( 'Escape' );
		await expect( page.getByRole( 'listbox' ) ).toBeHidden();

		// Only an omitted value clears an attribute here: a `null` would land
		// on the host as the string "null".
		await expect( editingHost ).not.toHaveAttribute( 'aria-controls' );
		await expect( editingHost ).not.toHaveAttribute( 'aria-owns' );
		await expect( editingHost ).not.toHaveAttribute(
			'aria-activedescendant'
		);
	} );

	test( 'should re-trigger autocomplete when backspacing into a completed mention', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();

		await page.keyboard.type( '@fr' );
		await expect(
			page.getByRole( 'option', {
				name: 'Frodo Baggins',
				selected: true,
			} )
		).toBeVisible();
		await page.keyboard.press( 'Enter' );

		// eslint-disable-next-line no-restricted-syntax, playwright/no-wait-for-timeout
		await page.waitForTimeout( 100 );
		await expect( page.getByRole( 'listbox' ) ).toBeHidden();

		// Backspace into the completed mention — should re-open the popup.
		await page.keyboard.press( 'Backspace' );
		await expect(
			page.getByRole( 'option', {
				name: 'Frodo Baggins',
			} )
		).toBeVisible();
	} );

	// The search term must reach the REST API unencoded. Pre-encoding it means
	// WordPress's `sanitize_text_field` strips every percent-encoded sequence,
	// so a non-latin term is erased entirely and matches every user.
	test( 'should filter mentions by non-latin search terms', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.getByRole( 'document', { name: 'Add default block' } )
			.click();

		await page.keyboard.type( '@შოთა' );

		await expect(
			page.getByRole( 'option', { name: 'შოთა რუსთაველი' } )
		).toBeVisible();
		await expect( page.getByRole( 'option' ) ).toHaveCount( 1 );
	} );
} );
