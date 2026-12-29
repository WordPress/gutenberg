import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from '@wordpress/element';
import TabbedSidebar from '../index';

globalThis.wpVitest.mockResizeObserver();

describe( 'TabbedSidebar', () => {
	it( 'renders a single panel without tab semantics', async () => {
		const user = userEvent.setup();
		const onClose = vi.fn();
		const panelRef = createRef< HTMLDivElement >();
		const sidebarRef = createRef< HTMLDivElement >();

		render(
			<TabbedSidebar
				ref={ sidebarRef }
				tabs={ [
					{
						name: 'blocks',
						title: 'Blocks',
						panel: <input aria-label="Search" />,
						panelRef,
					},
				] }
				onSelect={ vi.fn() }
				onClose={ onClose }
				closeButtonLabel="Close sidebar"
			/>
		);

		expect( screen.queryByRole( 'tablist' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'tab' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'tabpanel' ) ).not.toBeInTheDocument();
		expect( panelRef.current ).toContainElement(
			screen.getByRole( 'textbox', { name: 'Search' } )
		);
		expect( sidebarRef.current ).toContainElement( panelRef.current );
		await user.click(
			screen.getByRole( 'button', { name: 'Close sidebar' } )
		);
		expect( onClose ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'preserves tab navigation when multiple panels are available', async () => {
		const user = userEvent.setup();
		const onSelect = vi.fn();

		render(
			<TabbedSidebar
				tabs={ [
					{
						name: 'blocks',
						title: 'Blocks',
						panel: <p>Block contents</p>,
					},
					{
						name: 'patterns',
						title: 'Patterns',
						panel: <p>Pattern contents</p>,
					},
				] }
				defaultTabId="blocks"
				onSelect={ onSelect }
				onClose={ vi.fn() }
				closeButtonLabel="Close sidebar"
			/>
		);

		expect( screen.getByRole( 'tablist' ) ).toBeInTheDocument();
		expect(
			screen.getByRole( 'tabpanel', { name: 'Blocks' } )
		).toBeVisible();
		await user.click( screen.getByRole( 'tab', { name: 'Patterns' } ) );
		expect(
			screen.getByRole( 'tabpanel', { name: 'Patterns' } )
		).toBeVisible();
		expect( onSelect ).toHaveBeenCalledWith( 'patterns' );
	} );
} );
