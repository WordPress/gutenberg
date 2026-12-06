import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { createPortal, useState } from '@wordpress/element';
import * as Combobox from '../../form/primitives/combobox';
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

describe( 'useCloseOnFrameFocus', () => {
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
} );
