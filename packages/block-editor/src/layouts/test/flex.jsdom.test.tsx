import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { __experimentalToolsPanel as ToolsPanel } from '@wordpress/components';
import flex from '../flex';

globalThis.wpVitest.mockMatchMedia();

globalThis.wpVitest.mockResizeObserver();

const FlexLayoutInspectorControls = flex.inspectorControls;
const PANEL_ID = 'test-panel';

function renderInspectorControls( props = {} ) {
	return render(
		<ToolsPanel label="Layout" resetAll={ vi.fn() } panelId={ PANEL_ID }>
			<FlexLayoutInspectorControls
				clientId={ PANEL_ID }
				layout={ {} }
				onChange={ vi.fn() }
				{ ...props }
			/>
		</ToolsPanel>
	);
}

describe( 'getLayoutStyle', () => {
	it( 'should return an empty string if no non-default params are provided', () => {
		const expected = '';

		const result = flex.getLayoutStyle( {
			selector: '.my-container',
			layout: {},
			style: {},
			blockName: 'test-block',
			hasBlockGapSupport: false,
			layoutDefinitions: undefined,
		} );

		expect( result ).toBe( expected );
	} );

	it( 'should output flex-direction row when a viewport override switches a vertical layout to horizontal', () => {
		const result = flex.getLayoutStyle( {
			selector: '.my-container',
			layout: {
				type: 'flex',
				orientation: 'vertical',
				flexWrap: 'nowrap',
				justifyContent: 'center',
			},
			viewportOverrides: {
				orientation: 'horizontal',
				justifyContent: 'left',
			},
			style: {},
			blockName: 'test-block',
			hasBlockGapSupport: false,
			layoutDefinitions: undefined,
		} );

		expect( result ).toBe(
			'.my-container {\n\t\t\t\tflex-direction: row; justify-content: flex-start;\n\t\t\t}'
		);
	} );

	it( 'should keep flex-direction implicit when a viewport override does not change a horizontal orientation', () => {
		const result = flex.getLayoutStyle( {
			selector: '.my-container',
			layout: {
				type: 'flex',
				orientation: 'horizontal',
				justifyContent: 'left',
			},
			viewportOverrides: {
				justifyContent: 'right',
			},
			style: {},
			blockName: 'test-block',
			hasBlockGapSupport: false,
			layoutDefinitions: undefined,
		} );

		expect( result ).not.toContain( 'flex-direction' );
		expect( result ).toContain( 'justify-content: flex-end' );
	} );
} );

describe( 'FlexLayoutInspectorControls', () => {
	it( 'should update the justification from the select control', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		renderInspectorControls( { onChange } );

		await user.click(
			await screen.findByRole( 'combobox', { name: 'Justification' } )
		);
		await user.click(
			await screen.findByRole( 'option', { name: 'Space around' } )
		);

		expect( onChange ).toHaveBeenCalledWith( {
			justifyContent: 'space-around',
		} );
	} );

	it( 'should fall back to the first option when the justification is not available for the orientation', async () => {
		renderInspectorControls( {
			layout: { orientation: 'horizontal', justifyContent: 'stretch' },
		} );

		expect(
			await screen.findByRole( 'combobox', { name: 'Justification' } )
		).toHaveTextContent( 'Left' );
	} );

	it( 'should not change the justification when the orientation changes', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		const renderWithLayout = ( layout: Record< string, string > ) => (
			<ToolsPanel
				label="Layout"
				resetAll={ vi.fn() }
				panelId={ PANEL_ID }
			>
				<FlexLayoutInspectorControls
					clientId={ PANEL_ID }
					layout={ layout }
					onChange={ onChange }
				/>
			</ToolsPanel>
		);
		const { rerender } = render(
			renderWithLayout( {
				orientation: 'vertical',
				justifyContent: 'center',
			} )
		);
		await user.click(
			await screen.findByRole( 'combobox', { name: 'Justification' } )
		);
		await user.click(
			await screen.findByRole( 'option', { name: 'Stretch items' } )
		);
		expect( onChange ).toHaveBeenCalledWith( {
			orientation: 'vertical',
			justifyContent: 'stretch',
		} );
		onChange.mockClear();

		rerender(
			renderWithLayout( {
				orientation: 'vertical',
				justifyContent: 'stretch',
			} )
		);
		rerender(
			renderWithLayout( {
				orientation: 'horizontal',
				justifyContent: 'stretch',
			} )
		);

		expect(
			await screen.findByRole( 'combobox', { name: 'Justification' } )
		).toHaveTextContent( 'Left' );
		expect( onChange ).not.toHaveBeenCalled();
	} );

	it( 'should not render the wrap toggle by default', async () => {
		renderInspectorControls();
		await screen.findByRole( 'combobox', { name: 'Justification' } );

		expect(
			screen.queryByRole( 'checkbox', {
				name: 'Allow to wrap to multiple lines',
			} )
		).not.toBeInTheDocument();
	} );

	it( 'should render the wrap toggle when it has a value', async () => {
		renderInspectorControls( {
			layout: { flexWrap: 'nowrap' },
		} );

		expect(
			await screen.findByRole( 'checkbox', {
				name: 'Allow to wrap to multiple lines',
			} )
		).toBeInTheDocument();
	} );

	it( 'should allow the wrap toggle to be selected from the tools panel menu', async () => {
		const user = userEvent.setup();
		renderInspectorControls( {
			layoutBlockSupport: { allowWrap: true },
		} );

		await user.click(
			screen.getByRole( 'button', { name: /Layout options/i } )
		);
		await user.click(
			screen.getByRole( 'menuitemcheckbox', {
				name: 'Wrapping, show',
			} )
		);

		expect(
			screen.getByRole( 'checkbox', {
				name: 'Allow to wrap to multiple lines',
			} )
		).toBeInTheDocument();
	} );

	it( 'should not include the wrap toggle in the tools panel menu when allowWrap is false', async () => {
		const user = userEvent.setup();
		renderInspectorControls( {
			layoutBlockSupport: { allowWrap: false },
		} );

		await user.click(
			screen.getByRole( 'button', { name: /Layout options/i } )
		);

		expect(
			screen.queryByRole( 'menuitemcheckbox', {
				name: 'Wrapping, show',
			} )
		).not.toBeInTheDocument();
	} );
} );
