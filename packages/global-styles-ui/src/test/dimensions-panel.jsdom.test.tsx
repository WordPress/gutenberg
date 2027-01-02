import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mergeGlobalStyles } from '@wordpress/global-styles-engine';
import type { GlobalStylesConfig } from '@wordpress/global-styles-engine';
import { GlobalStylesContext } from '../context';
import DimensionsPanel from '../dimensions-panel';

globalThis.wpVitest.mockMatchMedia();

function renderDimensionsPanel( user: GlobalStylesConfig ) {
	const onChange = vi.fn();
	const base: GlobalStylesConfig = {
		settings: {
			layout: {
				contentSize: '600px',
				wideSize: '1100px',
			},
			spacing: {
				padding: true,
				margin: true,
				blockGap: true,
				units: [ 'px', 'em', 'rem' ],
			},
		},
		styles: {},
	};

	render(
		<GlobalStylesContext.Provider
			value={ {
				user,
				base,
				merged: mergeGlobalStyles( base, user ),
				onChange,
			} }
		>
			<DimensionsPanel />
		</GlobalStylesContext.Provider>
	);

	return { onChange };
}

describe( 'DimensionsPanel', () => {
	it( 'preserves block settings and existing styles when changing content width', () => {
		const { onChange } = renderDimensionsPanel( {
			settings: {
				blocks: {
					'core/image': {
						color: { custom: true },
					},
				},
			},
			styles: {
				spacing: {
					padding: { top: '50px' },
				},
				color: {
					text: '#111111',
				},
			},
		} );

		const contentWidth = screen.getByLabelText( 'Content width' );
		fireEvent.change( contentWidth, { target: { value: '700' } } );

		expect( onChange ).toHaveBeenCalledTimes( 1 );
		const [ nextUser ] = onChange.mock.calls[ 0 ];
		expect( nextUser.settings.layout ).toEqual( {
			contentSize: '700px',
		} );
		expect( nextUser.settings.blocks ).toEqual( {
			'core/image': {
				color: { custom: true },
			},
		} );
		expect( nextUser.styles ).toEqual( {
			spacing: {
				padding: { top: '50px' },
			},
			color: {
				text: '#111111',
			},
		} );
	} );

	it( 'resets both styles and layout settings in one update on Reset all', async () => {
		const user = userEvent.setup();
		const { onChange } = renderDimensionsPanel( {
			settings: {
				blocks: {
					'core/image': {
						color: { custom: true },
					},
				},
				layout: {
					contentSize: '700px',
				},
			},
			styles: {
				spacing: {
					padding: {
						top: '50px',
						right: '50px',
						bottom: '50px',
						left: '50px',
					},
				},
				color: {
					text: '#111111',
				},
			},
		} );

		await user.click(
			screen.getByRole( 'button', { name: 'Dimensions options' } )
		);
		await user.click(
			screen.getByRole( 'menuitem', { name: 'Reset all' } )
		);

		expect( onChange ).toHaveBeenCalledTimes( 1 );
		const [ nextUser ] = onChange.mock.calls[ 0 ];
		expect( nextUser.settings.blocks ).toEqual( {
			'core/image': {
				color: { custom: true },
			},
		} );
		expect( nextUser.settings.layout ).toBeUndefined();
		expect( nextUser.styles.spacing.padding ).toBeUndefined();
		expect( nextUser.styles.color ).toEqual( {
			text: '#111111',
		} );
	} );
} );
