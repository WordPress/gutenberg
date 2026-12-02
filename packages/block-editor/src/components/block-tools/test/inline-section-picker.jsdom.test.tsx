import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import InlineSectionPicker from '../inline-section-picker';

const useStyleOverride = vi.fn();
const elements: Record< string, HTMLElement > = {};

vi.mock( '../../../hooks/utils', () => ( {
	useStyleOverride: ( options: { css?: string } ) =>
		useStyleOverride( options ),
} ) );

vi.mock( '../../block-list/use-block-props/use-block-refs', () => ( {
	useBlockElement: ( clientId: string ) => elements[ clientId ] ?? null,
} ) );

vi.mock( '../zoom-out-mode-section-picker', () => ( {
	default: () => <div>Picker</div>,
} ) );

/**
 * A block element laid out at `height` and drawn at `height * scale`.
 *
 * @param height Laid out height.
 * @param scale  How much smaller it's drawn.
 * @return The element.
 */
function blockElement( height: number, scale = 1 ) {
	const element = document.createElement( 'div' );
	Object.defineProperty( element, 'offsetHeight', { value: height } );
	element.getBoundingClientRect = () =>
		new window.DOMRect( 0, 0, 800 * scale, height * scale );
	return element;
}

function lastCss() {
	return useStyleOverride.mock.lastCall?.[ 0 ].css;
}

describe( 'InlineSectionPicker', () => {
	beforeEach( () => {
		useStyleOverride.mockClear();
		for ( const key of Object.keys( elements ) ) {
			delete elements[ key ];
		}
		window.ResizeObserver = class {
			observe() {}
			disconnect() {}
			unobserve() {}
		} as unknown as typeof ResizeObserver;
	} );

	const props = {
		insertionIndex: 1,
		onClose: () => {},
		onViewAll: () => {},
		rootClientId: '',
	};

	test( 'opens the gap after the section before it', async () => {
		elements.a = blockElement( 300 );
		elements.b = blockElement( 300 );
		render(
			<InlineSectionPicker
				{ ...props }
				nextClientId="b"
				previousClientId="a"
			/>
		);

		await screen.findByText( 'Picker' );

		// The estimated height, with space either side.
		expect( lastCss() ).toBe(
			'[data-block="a"] { margin-block-end: 472px !important; }'
		);
	} );

	test( 'opens the gap before the first section', async () => {
		elements.b = blockElement( 300 );
		render( <InlineSectionPicker { ...props } nextClientId="b" /> );
		await screen.findByText( 'Picker' );

		expect( lastCss() ).toBe(
			'[data-block="b"] { margin-block-start: 472px !important; }'
		);
	} );

	test( 'opens a gap the picker fits in when the canvas is drawn smaller', async () => {
		elements.a = blockElement( 300, 0.5 );
		render( <InlineSectionPicker { ...props } previousClientId="a" /> );
		await screen.findByText( 'Picker' );

		expect( lastCss() ).toBe(
			'[data-block="a"] { margin-block-end: 944px !important; }'
		);
	} );
} );
