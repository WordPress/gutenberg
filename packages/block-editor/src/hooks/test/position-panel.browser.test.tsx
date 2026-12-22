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
import { useState } from '@wordpress/element';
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

	it( 'has no offset control for fixed', async () => {
		await setup( { type: 'fixed', top: '20px' } );

		expect(
			page.getByRole( 'radio', { name: 'Top' } ).query()
		).not.toBeInTheDocument();
		expect( offsetInput().query() ).not.toBeInTheDocument();
	} );

	it( 'resets to 0px on the same edge', async () => {
		const setAttributes = await setup( { type: 'sticky', bottom: '20px' } );

		await toggleOffset();

		expect( setAttributes ).toHaveBeenCalledWith( {
			style: { position: { type: 'sticky', bottom: '0px' } },
		} );
	} );

	it( 'shows the inherited edge and offset in a viewport state', async () => {
		setViewport( '@mobile' );
		await setup( { type: 'sticky', bottom: '20px' } );

		await expect
			.element( page.getByRole( 'radio', { name: 'Bottom' } ) )
			.toBeChecked();
		// Inherited, so there is nothing to reset and the control stays hidden.
		expect( offsetInput().query() ).not.toBeInTheDocument();
	} );

	it( 'clears the default edge when a viewport picks the other one', async () => {
		setViewport( '@mobile' );
		const setAttributes = await setup( { type: 'sticky', top: '20px' } );

		await userEvent.click( page.getByRole( 'radio', { name: 'Bottom' } ) );

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: {
				position: { type: 'sticky', top: '20px' },
				'@mobile': { position: { top: 'auto', bottom: '20px' } },
			},
		} );
	} );

	it( 'resets a viewport offset to the default one', async () => {
		setViewport( '@mobile' );
		const setAttributes = await setup(
			{ type: 'sticky', top: '20px' },
			{ '@mobile': { position: { top: '5px', bottom: 'auto' } } }
		);

		await toggleOffset();

		expect( setAttributes ).toHaveBeenCalledWith( {
			style: {
				position: { type: 'sticky', top: '20px' },
				'@mobile': { position: { top: '20px', bottom: 'auto' } },
			},
		} );
	} );

	it( 'gives a viewport its own edge when there is none to inherit', async () => {
		setViewport( '@mobile' );
		const setAttributes = await setup( { type: '' } );

		await userEvent.click(
			page.getByRole( 'combobox', { name: 'Position' } )
		);
		await userEvent.click( page.getByRole( 'option', { name: /Sticky/ } ) );

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: {
				position: { type: '' },
				'@mobile': {
					position: { type: 'sticky', top: '0px', bottom: 'auto' },
				},
			},
		} );
	} );

	it( 'clears all sides when the position type changes', async () => {
		const setAttributes = await setup( {
			type: 'fixed',
			right: '4px',
			bottom: '20px',
			left: '10px',
		} );

		await userEvent.click(
			page.getByRole( 'combobox', { name: 'Position' } )
		);
		await userEvent.click( page.getByRole( 'option', { name: /Sticky/ } ) );

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: { position: { type: 'sticky', top: '0px' } },
		} );
	} );

	it( 'leaves a fixed type the block does not support', async () => {
		const setAttributes = vi.fn();
		function Panel() {
			const [ style, setStyle ] = useState( {
				position: { type: 'fixed' },
			} );
			return (
				<PositionPanelPure
					clientId="a"
					name="test/position"
					style={ style }
					setAttributes={ ( next: any ) => {
						setAttributes( next );
						setStyle( next.style );
					} }
				/>
			);
		}
		await render( <Panel /> );

		await userEvent.click(
			page.getByRole( 'combobox', { name: 'Position' } )
		);
		await userEvent.click( page.getByRole( 'option', { name: /Sticky/ } ) );

		await expect
			.element( page.getByRole( 'radio', { name: 'Top' } ) )
			.toBeChecked();
		expect( setAttributes ).toHaveBeenCalledTimes( 1 );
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

it( 'computes the PHP output for an `auto` top to `auto`', async () => {
	// As `lib/block-supports/position.php` prints it.
	const { container } = await render(
		<div
			style={ {
				position: 'sticky',
				top: 'calc(auto + var(--wp-admin--admin-bar--position-offset, 0px))',
				bottom: '0px',
			} }
		/>
	);
	const element = container.firstElementChild as HTMLElement;

	expect( element.computedStyleMap().get( 'top' )?.toString() ).toBe(
		'auto'
	);
} );
