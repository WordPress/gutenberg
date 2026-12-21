import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import * as AlertDialog from '../../alert-dialog';
import * as Dialog from '../../dialog';
import * as Drawer from '../../drawer';

const overlays: Array< [ string, ( children: ReactNode ) => ReactNode ] > = [
	[
		'Dialog',
		( children ) => (
			<Dialog.Root defaultOpen>
				<Dialog.Popup>
					<Dialog.Title>Title</Dialog.Title>
					{ children }
				</Dialog.Popup>
			</Dialog.Root>
		),
	],
	[
		'AlertDialog',
		( children ) => (
			<AlertDialog.Root defaultOpen>
				<AlertDialog.Popup title="Title">
					{ children }
				</AlertDialog.Popup>
			</AlertDialog.Root>
		),
	],
	[
		'Drawer',
		( children ) => (
			<Drawer.Root defaultOpen>
				<Drawer.Popup>
					<Drawer.Title>Title</Drawer.Title>
					{ children }
				</Drawer.Popup>
			</Drawer.Root>
		),
	],
];

const NAVIGATION_KEYS = [
	'ArrowUp',
	'ArrowDown',
	'ArrowLeft',
	'ArrowRight',
	'Home',
	'End',
];

describe( 'overlay key propagation', () => {
	it.each( overlays )(
		'%s keeps navigation keys from reaching React ancestors outside the popup',
		async ( _name, renderOverlay ) => {
			const onAncestorKeyDown = vi.fn();
			const onPopupKeyDown = vi.fn();
			render(
				// Stands in for a composite, such as a toolbar or a menu from
				// another bundle, that the popup is portaled out of.
				// eslint-disable-next-line jsx-a11y/no-static-element-interactions
				<div onKeyDown={ ( event ) => onAncestorKeyDown( event.key ) }>
					{ renderOverlay(
						<button
							type="button"
							onKeyDown={ ( event ) =>
								onPopupKeyDown( event.key )
							}
						>
							Inside
						</button>
					) }
				</div>
			);

			const inside = await screen.findByRole( 'button', {
				name: 'Inside',
			} );
			for ( const key of [ ...NAVIGATION_KEYS, 'a' ] ) {
				fireEvent.keyDown( inside, { key } );
			}

			expect( onPopupKeyDown ).toHaveBeenCalledTimes(
				NAVIGATION_KEYS.length + 1
			);
			for ( const key of NAVIGATION_KEYS ) {
				expect( onAncestorKeyDown ).not.toHaveBeenCalledWith( key );
			}
			expect( onAncestorKeyDown ).toHaveBeenCalledWith( 'a' );
		}
	);
} );
