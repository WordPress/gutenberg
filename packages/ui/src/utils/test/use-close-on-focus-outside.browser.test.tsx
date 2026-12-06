import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { createPortal, useState } from '@wordpress/element';
import * as Combobox from '../../form/primitives/combobox';
import * as Menu from '../../menu';
import * as Popover from '../../popover';

function Canvas( { children }: { children: ReactNode } ) {
	const [ body, setBody ] = useState< HTMLElement >();
	return (
		<>
			<input aria-label="Outside" />
			<iframe
				title="Canvas"
				srcDoc="<!doctype html>"
				onLoad={ ( event ) =>
					setBody( event.currentTarget.contentDocument?.body )
				}
			/>
			{ body && createPortal( children, body ) }
		</>
	);
}

describe( 'useCloseOnFocusOutside', () => {
	it( 'keeps a combobox open when its input inside an iframe is clicked', async () => {
		await render(
			<Canvas>
				<Combobox.Root items={ [ 'Apple' ] }>
					<Combobox.InputGroup>
						<Combobox.Input aria-label="Fruit" />
					</Combobox.InputGroup>
				</Combobox.Root>
			</Canvas>
		);
		const input = page
			.frameLocator( page.getByTitle( 'Canvas', { exact: true } ) )
			.getByRole( 'combobox', { name: 'Fruit', exact: true } );
		const outside = page.getByRole( 'textbox', {
			name: 'Outside',
			exact: true,
		} );

		await outside.click();
		await expect.element( outside ).toHaveFocus();
		await input.click();

		await expect
			.element( input )
			.toHaveAttribute( 'aria-expanded', 'true' );
	} );

	it( 'closes a popover when its trigger inside an iframe is clicked again', async () => {
		await render(
			<Canvas>
				<Popover.Root>
					<Popover.Trigger>Open</Popover.Trigger>
					<Popover.Popup>
						<Popover.Title>Title</Popover.Title>
					</Popover.Popup>
				</Popover.Root>
			</Canvas>
		);
		const trigger = page
			.frameLocator( page.getByTitle( 'Canvas', { exact: true } ) )
			.getByRole( 'button', { name: 'Open', exact: true } );

		await trigger.click();
		await expect
			.element(
				page.getByRole( 'dialog', { name: 'Title', exact: true } )
			)
			.toHaveFocus();
		await trigger.click();

		await expect
			.element( trigger )
			.toHaveAttribute( 'aria-expanded', 'false' );
	} );

	it( 'keeps a menu open when focus moves into an iframe while its trigger is pressed', async () => {
		let canvasInput: HTMLInputElement | null = null;
		await render(
			<>
				<input
					aria-label="Link"
					onBlur={ () => setTimeout( () => canvasInput?.focus() ) }
				/>
				<Menu.Root modal={ false }>
					<Menu.Trigger>Options</Menu.Trigger>
					<Menu.Popup>
						<Menu.Item>
							<Menu.ItemLabel>Item</Menu.ItemLabel>
						</Menu.Item>
					</Menu.Popup>
				</Menu.Root>
				<Canvas>
					<input
						ref={ ( element ) => {
							canvasInput = element;
						} }
					/>
				</Canvas>
			</>
		);
		const trigger = page.getByRole( 'button', {
			name: 'Options',
			exact: true,
		} );

		await page
			.getByRole( 'textbox', { name: 'Link', exact: true } )
			.click();
		await trigger.click( { delay: 100 } );

		await expect
			.element( trigger )
			.toHaveAttribute( 'aria-expanded', 'true' );
	} );

	it( 'keeps a popover open when it opens an overlay outside its React tree', async () => {
		let overlay: HTMLElement | null = null;
		await render(
			<>
				<Popover.Root>
					<Popover.Trigger>Open</Popover.Trigger>
					<Popover.Popup>
						<Popover.Title>Title</Popover.Title>
						<button onClick={ () => overlay?.focus() }>
							Media Library
						</button>
					</Popover.Popup>
				</Popover.Root>
				<div
					ref={ ( element ) => {
						overlay = element;
					} }
					role="dialog"
					aria-label="Media"
					tabIndex={ -1 }
				/>
			</>
		);
		const trigger = page.getByRole( 'button', {
			name: 'Open',
			exact: true,
		} );

		await trigger.click();
		await page
			.getByRole( 'button', { name: 'Media Library', exact: true } )
			.click();
		await expect
			.element(
				page.getByRole( 'dialog', { name: 'Media', exact: true } )
			)
			.toHaveFocus();
		// The popup closes in a timeout.
		await new Promise( ( resolve ) => setTimeout( resolve, 50 ) );

		await expect
			.element( trigger )
			.toHaveAttribute( 'aria-expanded', 'true' );
	} );
} );
