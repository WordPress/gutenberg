import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
	afterAll,
	afterEach,
	beforeAll,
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

function setup( position: PositionStyle ) {
	const setAttributes = vi.fn();
	render(
		<ToolsPanel label="Position" resetAll={ () => {} }>
			<PositionPanelPure
				clientId="a"
				name="test/position"
				style={ { position } }
				setAttributes={ setAttributes }
			/>
		</ToolsPanel>
	);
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

	afterEach( () => {
		act( () => setViewport( 'default' ) );
	} );

	afterAll( () => {
		unregisterBlockType( 'test/position' );
	} );

	it( 'is hidden until it is turned on from the panel menu', async () => {
		setup( { type: 'sticky', top: '0px' } );

		expect(
			screen.queryByRole( 'group', { name: 'Position offset' } )
		).not.toBeInTheDocument();

		await toggleOffset();

		expect(
			screen.getByRole( 'group', { name: 'Position offset' } )
		).toBeVisible();
	} );

	it( 'shows only the top and bottom sides for sticky', () => {
		setup( { type: 'sticky', top: '20px' } );

		expect(
			screen.getByRole( 'slider', { name: 'Top side' } )
		).toBeVisible();
		expect(
			screen.getByRole( 'slider', { name: 'Bottom side' } )
		).toBeVisible();
		expect(
			screen.queryByRole( 'slider', { name: 'Left side' } )
		).not.toBeInTheDocument();
	} );

	it( 'shows all sides for fixed', () => {
		setup( { type: 'fixed', top: '20px' } );

		expect(
			screen.getByRole( 'slider', { name: 'Left side' } )
		).toBeVisible();
	} );

	it( 'resets to a `top` of 0px and keeps the position type', async () => {
		const setAttributes = setup( {
			type: 'sticky',
			top: '20px',
			bottom: '10px',
		} );

		await toggleOffset();

		expect( setAttributes ).toHaveBeenCalledWith( {
			style: { position: { type: 'sticky', top: '0px' } },
		} );
	} );

	it( 'stores only the overridden sides in a viewport state', async () => {
		setViewport( '@mobile' );
		const setAttributes = setup( { type: 'sticky', top: '20px' } );

		// The inherited offset is not a value of this viewport, so the control
		// starts hidden.
		expect(
			screen.queryByRole( 'slider', { name: 'Top side' } )
		).not.toBeInTheDocument();

		await toggleOffset();
		fireEvent.change(
			screen.getByRole( 'slider', { name: 'Bottom side' } ),
			{ target: { value: '8' } }
		);

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: {
				position: { type: 'sticky', top: '20px' },
				'@mobile': { position: { bottom: '8px' } },
			},
		} );
	} );
} );
