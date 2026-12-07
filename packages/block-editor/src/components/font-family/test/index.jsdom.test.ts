import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from '@wordpress/element';
import FontFamilyControl from '..';

const mockUseSettings = vi.fn< () => unknown[] >();

vi.mock( import( '../../use-settings' ), () => ( {
	useSettings: () => mockUseSettings(),
} ) );

beforeEach( () => {
	mockUseSettings.mockReturnValue( [ {} ] );
} );

it( 'keeps Default selected when resetting the font family to an empty string', async () => {
	const user = userEvent.setup();
	const onChange = vi.fn();
	function TestControl() {
		const [ value, setValue ] = useState( '' );
		return createElement( FontFamilyControl, {
			fontFamilies: [ { name: 'Serif', fontFamily: 'serif' } ],
			value,
			onChange: ( nextValue ) => {
				onChange( nextValue );
				setValue( nextValue );
			},
		} );
	}
	render( createElement( TestControl ) );
	const trigger = screen.getByRole( 'combobox', { name: 'Font' } );
	expect( trigger ).toHaveTextContent( 'Default' );
	await user.click( trigger );
	await user.click( await screen.findByRole( 'option', { name: 'Serif' } ) );
	expect( onChange ).toHaveBeenLastCalledWith( 'serif' );
	expect( trigger ).toHaveTextContent( 'Serif' );
	await user.click( trigger );
	await user.click(
		await screen.findByRole( 'option', { name: 'Default' } )
	);
	expect( onChange ).toHaveBeenLastCalledWith( '' );
	expect( trigger ).toHaveTextContent( 'Default' );
} );

it( 'Font preserves forwarded trigger callbacks', async () => {
	const user = userEvent.setup();
	const onFocus = vi.fn();
	const onBlur = vi.fn();
	render(
		createElement( FontFamilyControl, {
			fontFamilies: [ { name: 'Serif', fontFamily: 'serif' } ],
			value: 'serif',
			describedBy: 'Choose the font family',
			size: 'small',
			onChange: vi.fn(),
			onFocus,
			onBlur,
		} )
	);
	const trigger = screen.getByRole( 'combobox', { name: 'Font' } );
	await user.tab();
	expect( trigger ).toHaveFocus();
	expect( onFocus ).toHaveBeenCalledTimes( 1 );
	await user.tab();
	expect( onBlur ).toHaveBeenCalledTimes( 1 );
} );

it( 'keeps the selected font hint visible and exposes it as an accessible description', () => {
	render(
		createElement( FontFamilyControl, {
			fontFamilies: [ { name: 'Serif', fontFamily: 'serif' } ],
			value: 'serif',
			onChange: vi.fn(),
			options: [
				{
					key: 'serif',
					name: 'Serif',
					hint: 'A font for body text',
				},
			],
			showSelectedHint: true,
			describedBy: 'Choose the font family',
		} )
	);
	const trigger = screen.getByRole( 'combobox', { name: 'Font' } );
	expect( trigger ).toHaveTextContent( 'Serif A font for body text' );
	expect( trigger ).toHaveAccessibleDescription(
		'A font for body text Choose the font family'
	);
	expect( screen.getByText( 'A font for body text' ) ).toHaveAttribute(
		'aria-hidden',
		'true'
	);
} );

it( 'merges default, theme, and custom font families from settings when fontFamilies prop is omitted', async () => {
	const user = userEvent.setup();
	const onChange = vi.fn();
	mockUseSettings.mockReturnValue( [
		{
			default: [ { name: 'System', fontFamily: 'system-ui' } ],
			theme: [ { name: 'Serif', fontFamily: 'serif' } ],
			custom: [ { name: 'Custom Sans', fontFamily: '"Custom Sans"' } ],
		},
	] );

	render( createElement( FontFamilyControl, { onChange } ) );

	const trigger = screen.getByRole( 'combobox', { name: 'Font' } );
	await user.click( trigger );

	const options = await screen.findAllByRole( 'option' );
	expect( options.map( ( option ) => option.textContent ) ).toEqual( [
		'Default',
		'System',
		'Serif',
		'Custom Sans',
	] );

	await user.click( options[ 3 ] );
	expect( onChange ).toHaveBeenCalledWith( '"Custom Sans"' );
} );

it( 'returns null when settings fontFamilies is undefined or has no presets', () => {
	mockUseSettings.mockReturnValueOnce( [ undefined ] );
	const { container, rerender } = render(
		createElement( FontFamilyControl, { onChange: vi.fn() } )
	);
	expect( container ).toBeEmptyDOMElement();

	mockUseSettings.mockReturnValueOnce( [ { theme: [] } ] );
	rerender( createElement( FontFamilyControl, { onChange: vi.fn() } ) );
	expect( container ).toBeEmptyDOMElement();
} );
