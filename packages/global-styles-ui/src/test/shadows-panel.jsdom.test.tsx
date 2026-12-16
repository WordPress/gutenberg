import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ShadowsPanel from '../shadows-panel';
import { usePresets } from '../presets/use-presets';

globalThis.wpVitest.mockMatchMedia();

vi.mock( import( '../presets/use-presets' ), () => ( {
	usePresets: vi.fn() as never,
} ) );
vi.mock( import( '../hooks' ), () => ( {
	useSetting: vi.fn( () => [ false ] ) as never,
} ) );
vi.mock( import( '../presets/preset-group' ), async () => {
	const { createElement } = await import( 'react' );
	return {
		default: ( ( {
			addLabel,
			onAdd,
		}: {
			addLabel?: string;
			onAdd?: () => void;
		} ) =>
			addLabel
				? createElement( 'button', { onClick: onAdd }, addLabel )
				: null ) as never,
	};
} );

const themePresets = [
	{ name: 'Shadow 1', slug: 'shadow-1', shadow: '0 1px 2px rgba(0,0,0,.2)' },
	{ name: 'Shadow 2', slug: 'shadow-2', shadow: '0 2px 4px rgba(0,0,0,.2)' },
];

describe( 'ShadowsPanel', () => {
	let setCustomPresets: ReturnType< typeof vi.fn >;

	beforeEach( () => {
		setCustomPresets = vi.fn();
		vi.mocked( usePresets ).mockImplementation( ( (
			_path: string,
			origin: string
		) => ( {
			presets: origin === 'theme' ? themePresets : [],
			basePresets: [],
			setPresets: origin === 'custom' ? setCustomPresets : vi.fn(),
		} ) ) as never );
	} );

	it( 'gives a new custom shadow a slug no theme preset already uses', () => {
		render( <ShadowsPanel /> );

		fireEvent.click( screen.getByText( 'Add shadow' ) );

		expect( setCustomPresets ).toHaveBeenCalledTimes( 1 );
		expect( setCustomPresets.mock.calls[ 0 ][ 0 ] ).toEqual( [
			expect.objectContaining( { slug: 'shadow-3' } ),
		] );
	} );
} );
