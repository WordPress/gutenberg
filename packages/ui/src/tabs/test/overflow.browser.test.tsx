import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { Tabs } from '../..';
import styles from '../style.module.scss';

function OverflowTabs( {
	tabWidth = 100,
	listWidth,
	wrapper = ( list ) => list,
}: {
	tabWidth?: number;
	listWidth?: number;
	wrapper?: ( list: ReactNode ) => ReactNode;
} ) {
	return (
		<Tabs.Root defaultValue="one">
			{ wrapper(
				<Tabs.List style={ { width: listWidth } }>
					<Tabs.Tab value="one">
						<span
							style={ {
								display: 'inline-block',
								width: tabWidth,
							} }
						>
							One
						</span>
					</Tabs.Tab>
					<Tabs.Tab value="two">
						<span
							style={ {
								display: 'inline-block',
								width: tabWidth,
							} }
						>
							Two
						</span>
					</Tabs.Tab>
				</Tabs.List>
			) }
			<Tabs.Panel value="one">One panel</Tabs.Panel>
			<Tabs.Panel value="two">Two panel</Tabs.Panel>
		</Tabs.Root>
	);
}

describe( 'Tabs.List overflow fade', () => {
	it( 'clears the fade when a tab reflows to fit', async () => {
		const view = await render( <OverflowTabs listWidth={ 173 } /> );
		const tablist = screen.getByRole( 'tablist' );

		await waitFor( () => {
			expect( tablist ).toHaveClass( styles[ 'is-overflowing-last' ] );
		} );

		await view.rerender(
			<OverflowTabs listWidth={ 173 } tabWidth={ 10 } />
		);

		await waitFor( () => {
			expect( tablist ).not.toHaveClass(
				styles[ 'is-overflowing-last' ]
			);
		} );
	} );

	it( 'scrolls when the list shrinks inside a flex container', async () => {
		await render(
			<OverflowTabs
				wrapper={ ( list ) => (
					<div style={ { display: 'flex', width: 200 } }>
						{ list }
						<button type="button">Close</button>
					</div>
				) }
			/>
		);
		const tablist = screen.getByRole( 'tablist' );

		await waitFor( () => {
			expect( tablist ).toHaveClass( styles[ 'is-scrolling' ] );
		} );
		expect( tablist.parentElement?.scrollWidth ).toBe(
			tablist.parentElement?.clientWidth
		);
	} );

	it( 'scrolls when the list is inside a narrower block container', async () => {
		await render(
			<OverflowTabs
				wrapper={ ( list ) => (
					<div style={ { width: 150 } }>{ list }</div>
				) }
			/>
		);
		const tablist = screen.getByRole( 'tablist' );

		await waitFor( () => {
			expect( tablist ).toHaveClass( styles[ 'is-scrolling' ] );
		} );
		expect( tablist.parentElement?.scrollWidth ).toBe(
			tablist.parentElement?.clientWidth
		);
	} );
} );
