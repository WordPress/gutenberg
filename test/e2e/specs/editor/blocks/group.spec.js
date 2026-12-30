const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

test.describe( 'Group', () => {
	test.beforeEach( async ( { admin } ) => {
		await admin.createNewPost();
	} );

	test( 'can be created using the block inserter', async ( {
		editor,
		page,
	} ) => {
		// Search for the group block and insert it.
		const inserterButton = page.locator(
			'role=button[name="Block Inserter"i]'
		);

		await inserterButton.click();

		await page.getByRole( 'searchbox', { name: 'Search' } ).type( 'Group' );

		await page
			.getByRole( 'listbox', { name: 'Blocks' } )
			.getByRole( 'option', { name: 'Group' } )
			.click();

		// Select the default, selected Group layout from the variation picker.
		await editor.canvas
			.locator(
				'role=button[name="Group: Gather blocks in a container."i]'
			)
			.click();

		expect( await editor.getEditedPostContent() ).toMatchSnapshot();
	} );

	test( 'can be created using the slash inserter', async ( {
		editor,
		page,
	} ) => {
		await editor.canvas
			.locator( 'role=document[name="Add default block"i]' )
			.click();
		await page.keyboard.type( '/group' );
		await expect(
			page.locator( 'role=option[name="Group"i][selected]' )
		).toBeVisible();
		await page.keyboard.press( 'Enter' );

		// Select the default, selected Group layout from the variation picker.
		await editor.canvas
			.locator(
				'role=button[name="Group: Gather blocks in a container."i]'
			)
			.click();

		expect( await editor.getEditedPostContent() ).toMatchSnapshot();
	} );

	test( 'can have other blocks appended to it using the button appender', async ( {
		editor,
		page,
	} ) => {
		await editor.insertBlock( { name: 'core/group' } );
		await editor.canvas
			.locator(
				'button[aria-label="Group: Gather blocks in a container."]'
			)
			.click();
		await editor.canvas.locator( 'role=button[name="Add block"i]' ).click();
		await page
			.getByRole( 'listbox', { name: 'Blocks' } )
			.getByRole( 'option', { name: 'Paragraph' } )
			.click();
		await page.keyboard.type( 'Group Block with a Paragraph' );

		expect( await editor.getEditedPostContent() ).toMatchSnapshot();
	} );

	test( 'is selected with Backspace instead of merged into', async ( {
		editor,
		page,
	} ) => {
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '1' );
		await editor.transformBlockTo( 'core/group' );
		await page.keyboard.press( 'Enter' );
		await page.keyboard.type( '2' );

		const expectedBlocks = [
			{
				name: 'core/group',
				innerBlocks: [
					{ name: 'core/paragraph', attributes: { content: '1' } },
				],
			},
			{ name: 'core/paragraph', attributes: { content: '2' } },
		];

		await expect.poll( editor.getBlocks ).toMatchObject( expectedBlocks );

		// The group is a hard boundary: Backspace at the start of the
		// following paragraph selects it and merges nothing.
		await page.keyboard.press( 'ArrowLeft' );
		await page.keyboard.press( 'Backspace' );

		await expect
			.poll( () =>
				page.evaluate( () => {
					const { getSelectedBlockClientId, getBlockName } =
						window.wp.data.select( 'core/block-editor' );
					return getBlockName( getSelectedBlockClientId() );
				} )
			)
			.toBe( 'core/group' );
		await expect.poll( editor.getBlocks ).toMatchObject( expectedBlocks );
	} );

	test.describe( 'grid and canvas variations', () => {
		test.beforeAll( async ( { requestUtils } ) => {
			await requestUtils.setGutenbergExperiments( [
				'gutenberg-grid-interactivity',
			] );
		} );

		test.afterAll( async ( { requestUtils } ) => {
			await requestUtils.setGutenbergExperiments( [] );
		} );

		test( 'drops a block into a specific Canvas cell', async ( {
			editor,
			page,
		} ) => {
			await page.setViewportSize( { width: 1280, height: 1000 } );
			await editor.insertBlock( {
				name: 'core/paragraph',
				attributes: { content: 'Move me' },
			} );
			await editor.insertBlock( {
				name: 'core/group',
				attributes: {
					layout: {
						type: 'grid',
						isManualPlacement: true,
						columnCount: 3,
						rowCount: 2,
					},
				},
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: {
							content: 'First cell',
							style: { layout: { columnStart: 1, rowStart: 1 } },
						},
					},
				],
			} );

			const canvas = editor.canvas.getByRole( 'document', {
				name: 'Block: Canvas',
			} );
			const source = editor.canvas
				.getByRole( 'document', { name: 'Block: Paragraph' } )
				.filter( { hasText: 'Move me' } );
			await editor.selectBlocks( source );
			await editor.showBlockToolbar();

			const sourceBounds = await source.boundingBox();
			await expect( canvas ).toBeVisible();
			const bounds = await canvas.boundingBox();
			// Aim at the centre of the last column in the second row.
			const x = bounds.x + ( 5 * bounds.width ) / 6;
			const y = bounds.y + ( 3 * bounds.height ) / 4;
			const dragHandle = page
				.getByRole( 'toolbar', { name: 'Block tools' } )
				.getByRole( 'button', { name: 'Drag', exact: true } );
			await dragHandle.hover();
			await page.mouse.down();
			try {
				// Drag over the editor before entering the Canvas drop zone.
				await page.mouse.move(
					sourceBounds.x + sourceBounds.width / 2,
					sourceBounds.y + sourceBounds.height / 2,
					{ steps: 8 }
				);
				await page.mouse.move( x, y );
				// Some browsers need two moves to dispatch dragover.
				await page.mouse.move( x, y );
				const preview = editor.canvas.locator(
					'.block-editor-grid-visualizer__drop-preview'
				);
				await expect( preview ).toBeVisible();
				await expect( preview ).toHaveCSS( 'grid-column-start', '3' );
				await expect( preview ).toHaveCSS( 'grid-row-start', '2' );
			} finally {
				await page.mouse.up();
			}

			await expect.poll( editor.getBlocks ).toMatchObject( [
				{
					name: 'core/group',
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: { content: 'First cell' },
						},
						{
							name: 'core/paragraph',
							attributes: {
								content: 'Move me',
								style: {
									layout: { columnStart: 3, rowStart: 2 },
								},
							},
						},
					],
				},
			] );
		} );

		test( 'labels each empty Canvas cell appender with its row and column', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/group',
				attributes: {
					layout: {
						type: 'grid',
						isManualPlacement: true,
						columnCount: 3,
						rowCount: 2,
					},
				},
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: {
							content: 'First cell',
							style: { layout: { columnStart: 1, rowStart: 1 } },
						},
					},
				],
			} );
			await editor.selectBlocks(
				editor.canvas.getByRole( 'document', { name: 'Block: Canvas' } )
			);

			await expect(
				page.getByRole( 'button', {
					name: 'Add block at row 1, column 2',
				} )
			).toBeVisible();
			// The occupied cell has no appender.
			await expect(
				page.getByRole( 'button', {
					name: 'Add block at row 1, column 1',
				} )
			).toHaveCount( 0 );

			await page
				.getByRole( 'button', { name: 'Add block at row 2, column 3' } )
				.click();
			await page
				.getByRole( 'listbox', { name: 'Blocks' } )
				.getByRole( 'option', { name: 'Heading', exact: true } )
				.click();

			await expect.poll( editor.getBlocks ).toMatchObject( [
				{
					name: 'core/group',
					innerBlocks: [
						{ name: 'core/paragraph' },
						{
							name: 'core/heading',
							attributes: {
								style: {
									layout: { columnStart: 3, rowStart: 2 },
								},
							},
						},
					],
				},
			] );
		} );

		test( 'keeps sizing and focus when switching between Grid and Canvas', async ( {
			editor,
			page,
		} ) => {
			await editor.insertBlock( {
				name: 'core/group',
				attributes: {
					layout: {
						type: 'grid',
						columnCount: 4,
						minimumColumnWidth: '10rem',
					},
				},
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: { content: 'Paragraph' },
					},
				],
			} );
			await editor.selectBlocks(
				editor.canvas.getByRole( 'document', { name: 'Block: Grid' } )
			);
			await editor.openDocumentSettingsSidebar();
			await page
				.getByRole( 'radio', { name: 'Grid', exact: true } )
				.click();

			for ( const { key, to, layout } of [
				{
					key: 'ArrowRight',
					to: 'Canvas',
					layout: {
						type: 'grid',
						isManualPlacement: true,
						columnCount: 4,
						rowCount: 3,
						minimumColumnWidth: '10rem',
					},
				},
				{
					key: 'ArrowLeft',
					to: 'Grid',
					layout: {
						type: 'grid',
						columnCount: 4,
						minimumColumnWidth: '10rem',
					},
				},
			] ) {
				await test.step( `switch to ${ to }`, async () => {
					await page.keyboard.press( key );

					const radio = page.getByRole( 'radio', {
						name: to,
						exact: true,
					} );
					await expect( radio ).toBeChecked();
					await expect( radio ).toBeFocused();
					await expect(
						editor.canvas.getByRole( 'document', {
							name: 'Block: ' + to,
						} )
					).toHaveClass( /is-selected/ );
					await expect
						.poll(
							async () =>
								( await editor.getBlocks() )[ 0 ].attributes
									.layout
						)
						.toEqual( layout );
				} );
			}
		} );

		test( 'keeps the block expanded in List View when switching between Grid and Canvas', async ( {
			editor,
			page,
			pageUtils,
		} ) => {
			await editor.insertBlock( {
				name: 'core/group',
				attributes: { layout: { type: 'grid' } },
				innerBlocks: [
					{
						name: 'core/paragraph',
						attributes: { content: 'Paragraph' },
					},
				],
			} );
			await editor.openDocumentSettingsSidebar();
			await pageUtils.pressKeys( 'access+o' );
			const listView = page.getByRole( 'treegrid', {
				name: 'Block navigation structure',
			} );
			await listView.getByRole( 'link', { name: 'Grid' } ).click();
			await page.keyboard.press( 'ArrowRight' );
			const paragraphRow = listView.getByRole( 'link', {
				name: 'Paragraph',
			} );
			await expect( paragraphRow ).toBeVisible();

			await page
				.getByRole( 'radio', { name: 'Transform to Canvas' } )
				.click();

			await expect(
				listView.getByRole( 'link', { name: 'Canvas' } )
			).toBeVisible();
			await expect( paragraphRow ).toBeVisible();
		} );
	} );
} );
