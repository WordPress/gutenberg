import {
	afterAll,
	afterEach,
	beforeAll,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { cleanup, render } from 'vitest-browser-react';
import { page, userEvent } from 'vitest/browser';
import type { ReactNode } from 'react';
import {
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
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

async function setup(
	position: PositionStyle,
	states: Record< string, { position: PositionStyle } > = {}
) {
	const setAttributes = vi.fn();
	await render(
		<ToolsPanel label="Position" resetAll={ () => {} }>
			{ /* As in the block inspector, or the panel hides the controls. */ }
			<ToolsPanelItem
				label="Position"
				isShownByDefault
				hasValue={ () => true }
			>
				<PositionPanelPure
					clientId="a"
					name="test/position"
					style={ { position, ...states } }
					setAttributes={ setAttributes }
				/>
			</ToolsPanelItem>
		</ToolsPanel>
	);
	return setAttributes;
}

async function toggleOffset() {
	await userEvent.click(
		page.getByRole( 'button', { name: 'Position options' } )
	);
	await userEvent.click(
		page.getByRole( 'menuitemcheckbox', { name: /Position offset/ } )
	);
	await userEvent.keyboard( '{Escape}' );
}

const offsetInput = () =>
	page.getByRole( 'spinbutton', { name: 'Position offset' } );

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

	afterEach( async () => {
		// Unmount first, so no mounted panel reacts to the reset.
		await cleanup();
		setViewport( 'default' );
	} );

	afterAll( () => {
		unregisterBlockType( 'test/position' );
	} );

	it( 'is hidden until it is turned on from the panel menu', async () => {
		await setup( { type: 'sticky', top: '0px' } );

		expect( offsetInput().query() ).not.toBeInTheDocument();

		await toggleOffset();

		await expect.element( offsetInput() ).toBeVisible();
	} );

	it( 'offers a single offset for the edge the block sticks to', async () => {
		await setup( { type: 'sticky', bottom: '20px' } );

		await expect
			.element( page.getByRole( 'radio', { name: 'Bottom' } ) )
			.toBeChecked();
		await expect.element( offsetInput() ).toHaveValue( 20 );
		expect(
			page.getByRole( 'slider', { name: 'Top side' } ).query()
		).not.toBeInTheDocument();
	} );

	it( 'moves the offset to the other edge', async () => {
		const setAttributes = await setup( { type: 'sticky', top: '20px' } );

		await userEvent.click( page.getByRole( 'radio', { name: 'Bottom' } ) );

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: { position: { type: 'sticky', bottom: '20px' } },
		} );
	} );

	it( 'keeps the block stuck when the offset is cleared', async () => {
		const setAttributes = await setup( { type: 'sticky', bottom: '20px' } );

		await userEvent.clear( offsetInput() );

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: { position: { type: 'sticky', bottom: '0px' } },
		} );
	} );

	it( 'shows all sides for fixed', async () => {
		await setup( { type: 'fixed', top: '20px' } );

		await expect
			.element( page.getByRole( 'slider', { name: 'Left side' } ) )
			.toBeInTheDocument();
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
			page.getByRole( 'radio', { name: 'Bottom' } ).query()
		).not.toBeInTheDocument();

		await toggleOffset();
		await userEvent.fill( offsetInput(), '8' );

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

		await userEvent.click( page.getByRole( 'radio', { name: 'Bottom' } ) );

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

		await userEvent.click(
			page.getByRole( 'combobox', { name: 'Position' } )
		);
		await userEvent.click( page.getByRole( 'option', { name: /Sticky/ } ) );

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: {
				position: { type: 'sticky', bottom: '20px' },
				'@mobile': { position: { type: 'sticky' } },
			},
		} );
	} );
} );
