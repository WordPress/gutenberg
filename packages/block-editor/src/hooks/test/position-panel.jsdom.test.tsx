import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { registerBlockType, unregisterBlockType } from '@wordpress/blocks';
import { dispatch } from '@wordpress/data';
import { PositionPanelPure } from '../position';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';

vi.mock( '../../components/inspector-controls', () => ( {
	default: ( { children }: { children: React.ReactNode } ) => children,
} ) );

describe( 'PositionPanelPure sticky offset', () => {
	beforeAll( () => {
		registerBlockType( 'test/sticky', {
			apiVersion: 3,
			title: 'Sticky',
			category: 'text',
			supports: { position: { sticky: true } },
			save: () => null,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( 'test/sticky' );
	} );

	it( 'resets to a `top` of 0px so the block keeps sticking', async () => {
		const user = userEvent.setup();
		const setAttributes = vi.fn();
		render(
			<PositionPanelPure
				clientId="a"
				name="test/sticky"
				style={ { position: { type: 'sticky', top: '20px' } } }
				setAttributes={ setAttributes }
			/>
		);

		await user.click( screen.getByRole( 'button', { name: 'Reset' } ) );

		expect( setAttributes ).toHaveBeenCalledWith( {
			style: { position: { type: 'sticky', top: '0px' } },
		} );
	} );

	it( 'stores only the overridden sides in a viewport state', () => {
		unlock( dispatch( blockEditorStore ) ).setStyleStateViewport(
			'@mobile'
		);
		const setAttributes = vi.fn();
		render(
			<PositionPanelPure
				clientId="b"
				name="test/sticky"
				style={ { position: { type: 'sticky', top: '20px' } } }
				setAttributes={ setAttributes }
			/>
		);

		fireEvent.change( screen.getByRole( 'slider', { name: 'Left side' } ), {
			target: { value: '8' },
		} );

		expect( setAttributes ).toHaveBeenLastCalledWith( {
			style: {
				position: { type: 'sticky', top: '20px' },
				'@mobile': { position: { left: '8px' } },
			},
		} );
	} );
} );
