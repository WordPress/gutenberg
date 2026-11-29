import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { Tabs } from '../..';
import styles from '../style.module.scss';

function OverflowTabs( { tabWidth }: { tabWidth: number } ) {
	return (
		<Tabs.Root defaultValue="one">
			<Tabs.List style={ { width: 173 } }>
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
			<Tabs.Panel value="one">One panel</Tabs.Panel>
			<Tabs.Panel value="two">Two panel</Tabs.Panel>
		</Tabs.Root>
	);
}

describe( 'Tabs.List overflow fade', () => {
	it( 'clears the fade when a tab reflows to fit', async () => {
		const view = await render( <OverflowTabs tabWidth={ 100 } /> );
		const tablist = screen.getByRole( 'tablist' );

		await waitFor( () => {
			expect( tablist ).toHaveClass( styles[ 'is-overflowing-last' ] );
		} );

		await view.rerender( <OverflowTabs tabWidth={ 10 } /> );

		await waitFor( () => {
			expect( tablist ).not.toHaveClass(
				styles[ 'is-overflowing-last' ]
			);
		} );
	} );

	it( 'scrolls when the list shrinks inside a flex container', async () => {
		await render(
			<Tabs.Root defaultValue="one">
				<div style={ { display: 'flex', width: 200 } }>
					<Tabs.List>
						<Tabs.Tab value="one">
							<span
								style={ {
									display: 'inline-block',
									width: 100,
								} }
							>
								One
							</span>
						</Tabs.Tab>
						<Tabs.Tab value="two">
							<span
								style={ {
									display: 'inline-block',
									width: 100,
								} }
							>
								Two
							</span>
						</Tabs.Tab>
					</Tabs.List>
					<button type="button">Close</button>
				</div>
				<Tabs.Panel value="one">One panel</Tabs.Panel>
				<Tabs.Panel value="two">Two panel</Tabs.Panel>
			</Tabs.Root>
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
			<Tabs.Root defaultValue="one">
				<div style={ { width: 150 } }>
					<Tabs.List>
						<Tabs.Tab value="one">
							<span
								style={ {
									display: 'inline-block',
									width: 100,
								} }
							>
								One
							</span>
						</Tabs.Tab>
						<Tabs.Tab value="two">
							<span
								style={ {
									display: 'inline-block',
									width: 100,
								} }
							>
								Two
							</span>
						</Tabs.Tab>
					</Tabs.List>
				</div>
				<Tabs.Panel value="one">One panel</Tabs.Panel>
				<Tabs.Panel value="two">Two panel</Tabs.Panel>
			</Tabs.Root>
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
