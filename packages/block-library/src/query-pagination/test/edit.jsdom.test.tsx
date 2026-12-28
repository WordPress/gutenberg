import { beforeEach, describe, expect, test } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createBlock } from '@wordpress/blocks';
import {
	initializeEditor,
	selectBlock,
} from '@wordpress/integration-tests/helpers/integration-test-editor';
import { registerCoreBlocks } from '@wordpress/block-library';

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockResizeObserver();

async function setup(
	name: string,
	{ label, showLabel }: { label?: string; showLabel: boolean }
) {
	await initializeEditor(
		createBlock(
			'core/query-pagination',
			{ paginationArrow: 'arrow', showLabel },
			[ createBlock( name, { label } ) ]
		),
		false,
		{}
	);
}

describe.each( [
	{
		name: 'core/query-pagination-next',
		title: 'Next Page',
		canvasLabel: 'Next page link',
	},
	{
		name: 'core/query-pagination-previous',
		title: 'Previous Page',
		canvasLabel: 'Previous page link',
	},
] )( '$title block', ( { name, title, canvasLabel } ) => {
	beforeEach( () => {
		registerCoreBlocks();
	} );

	test( 'edits the label from the inspector while it is hidden', async () => {
		const user = userEvent.setup();
		await setup( name, { label: 'Tom &amp; Co', showLabel: false } );
		await selectBlock( `Block: ${ title }` );

		const field = await screen.findByRole( 'textbox', { name: 'Text' } );
		expect( field ).toHaveValue( 'Tom & Co' );
		expect(
			screen.queryByLabelText( canvasLabel )
		).not.toBeInTheDocument();

		await user.type( field, ' <b>' );
		expect( field ).toHaveValue( 'Tom & Co <b>' );
	} );

	test( 'keeps the inspector field and the canvas in sync', async () => {
		const user = userEvent.setup();
		await setup( name, { showLabel: true } );
		await selectBlock( `Block: ${ title }` );

		const field = await screen.findByRole( 'textbox', { name: 'Text' } );
		expect( field ).toHaveValue( '' );
		expect( field ).toHaveAttribute( 'placeholder', title );

		await user.type( field, 'Tom & <b>' );
		expect( screen.getByLabelText( canvasLabel ) ).toHaveTextContent(
			'Tom & <b>'
		);
	} );

	test.each( [ 'Text, reset to default', 'Reset all' ] )(
		'resets the label with "%s"',
		async ( menuItem ) => {
			const user = userEvent.setup();
			await setup( name, { label: 'Custom', showLabel: true } );
			await selectBlock( `Block: ${ title }` );

			const field = await screen.findByRole( 'textbox', {
				name: 'Text',
			} );
			await user.click(
				screen.getByRole( 'button', { name: `${ title } options` } )
			);
			await user.click(
				within( screen.getByRole( 'menu' ) ).getByRole( 'menuitem', {
					name: menuItem,
				} )
			);

			expect( field ).toHaveValue( '' );
			expect(
				screen.getByLabelText( canvasLabel )
			).not.toHaveTextContent( 'Custom' );
		}
	);
} );
