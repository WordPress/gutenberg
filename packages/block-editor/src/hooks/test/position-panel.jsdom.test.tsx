import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import type { ReactNode } from 'react';
import { __experimentalToolsPanel as ToolsPanel } from '@wordpress/components';
import { registerBlockType, unregisterBlockType } from '@wordpress/blocks';
import { dispatch } from '@wordpress/data';
import { PositionPanelPure } from '../position';
import type { PositionStyle } from '../types';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

vi.mock( import( '../../components/inspector-controls' ), () => ( {
	default: ( ( { children }: { children: ReactNode } ) => children ) as any,
} ) );

function setViewport( viewport: string ) {
	unlock( dispatch( blockEditorStore ) ).setStyleStateViewport( viewport );
}

// The toggle group updates itself after rendering.
function settle() {
	return act( () => new Promise( ( resolve ) => setTimeout( resolve ) ) );
}

async function setup(
	position: PositionStyle,
	states: Record< string, { position: PositionStyle } > = {}
) {
	const setAttributes = vi.fn();
	render(
		<ToolsPanel label="Position" resetAll={ () => {} }>
			<PositionPanelPure
				clientId="a"
				name="test/position"
				style={ { position, ...states } }
				setAttributes={ setAttributes }
			/>
		</ToolsPanel>
	);
	await settle();
	return setAttributes;
}

async function toggleOffset() {
	const user = userEvent.setup();
	await user.click(
		screen.getByRole( 'button', { name: 'Position options' } )
	);
	await user.click(
		screen.getByRole( 'menuitemcheckbox', { name: /Position offset/ } )
	);
	await settle();
}

describe( 'PositionPanelPure offset', () => {
	beforeAll( () => {
		registerBlockType( 'test/position', {
			apiVersion: 3,
			title: 'Position',
			category: 'text',
			supports: { position: { sticky: true } },
			save: () => null,
		} );
	} );

	beforeEach( () => {
		// Reset here, when no panel is mounted to react to it.
		act( () => setViewport( 'default' ) );
		// jsdom has no `ResizeObserver`, which the toggle group needs.
		vi.stubGlobal(
			'ResizeObserver',
			class {
				observe() {}
				unobserve() {}
				disconnect() {}
			}
		);
	} );

	afterAll( () => {
		unregisterBlockType( 'test/position' );
	} );

	it( 'is hidden until it is turned on from the panel menu', async () => {
		await setup( { type: 'sticky', top: '0px' } );

		expect(
			screen.queryByRole( 'spinbutton', { name: 'Position offset' } )
		).not.toBeInTheDocument();

		await toggleOffset();

		expect(
			screen.getByRole( 'spinbutton', { name: 'Position offset' } )
		).toBeVisible();
	} );

	it( 'offers a single offset for the edge the block sticks to', async () => {
		await setup( { type: 'sticky', bottom: '20px' } );

		expect( screen.getByRole( 'radio', { name: 'Bottom' } ) ).toBeChecked();
		expect(
			screen.getByRole( 'spinbutton', { name: 'Position offset' } )
		).toHaveValue( 20 );
		expect(
			screen.queryByRole( 'slider', { name: 'Top side' } )
		).not.toBeInTheDocument();
	} );

	it( 'moves the offset to the other edge', async () => {
		const setAttributes = await setup( { type: 'sticky', top: '20px' } );

		await userEvent.click(
			screen.getByRole( 'radio', { name: 'Bottom' } )
		);

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: { position: { type: 'sticky', bottom: '20px' } },
		} );
	} );

	it( 'keeps the block stuck when the offset is cleared', async () => {
		const setAttributes = await setup( { type: 'sticky', bottom: '20px' } );

		fireEvent.change(
			screen.getByRole( 'spinbutton', { name: 'Position offset' } ),
			{ target: { value: '' } }
		);

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: { position: { type: 'sticky', bottom: '0px' } },
		} );
	} );

	it( 'shows all sides for fixed', async () => {
		await setup( { type: 'fixed', top: '20px' } );

		expect(
			screen.getByRole( 'slider', { name: 'Left side' } )
		).toBeVisible();
	} );

	it( 'resets to 0px on the same edge', async () => {
		const setAttributes = await setup( { type: 'sticky', bottom: '20px' } );

		await toggleOffset();

		expect( setAttributes ).toHaveBeenCalledWith( {
			style: { position: { type: 'sticky', bottom: '0px' } },
		} );
	} );

	it( 'inherits the edge and stores only the offset in a viewport state', async () => {
		setViewport( '@mobile' );
		const setAttributes = await setup( { type: 'sticky', bottom: '20px' } );

		expect(
			screen.queryByRole( 'radio', { name: 'Bottom' } )
		).not.toBeInTheDocument();

		await toggleOffset();
		fireEvent.change(
			screen.getByRole( 'spinbutton', { name: 'Position offset' } ),
			{ target: { value: '8' } }
		);

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: {
				position: { type: 'sticky', bottom: '20px' },
				'@mobile': { position: { bottom: '8px' } },
			},
		} );
	} );

	it( 'moves viewport offsets along with the default edge', async () => {
		const setAttributes = await setup(
			{ type: 'sticky', top: '20px' },
			{
				'@mobile': { position: { top: '8px' } },
				'@tablet': {
					position: { type: 'fixed', top: '1px', bottom: '2px' },
				},
			}
		);

		await userEvent.click(
			screen.getByRole( 'radio', { name: 'Bottom' } )
		);

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: {
				position: { type: 'sticky', bottom: '20px' },
				'@mobile': { position: { bottom: '8px' } },
				'@tablet': {
					position: { type: 'fixed', top: '1px', bottom: '2px' },
				},
			},
		} );
	} );

	it( 'keeps the inherited bottom edge when a viewport sets the type', async () => {
		setViewport( '@mobile' );
		const setAttributes = await setup(
			{ type: 'sticky', bottom: '20px' },
			{ '@mobile': { position: { type: 'fixed' } } }
		);
		const user = userEvent.setup();

		await user.click(
			screen.getByRole( 'combobox', { name: 'Position' } )
		);
		// The listbox opens a frame after the click.
		await user.click(
			await screen.findByRole( 'option', { name: /Sticky/ } )
		);
		await settle();

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: {
				position: { type: 'sticky', bottom: '20px' },
				'@mobile': { position: { type: 'sticky' } },
			},
		} );
	} );
} );
