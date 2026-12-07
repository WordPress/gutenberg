import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import ResizableBox from '..';
import '../style.scss';

function getHandleDisplays( box: Element ) {
	const wrapper = box.querySelector(
		':scope > .components-resizable-box__handle-wrapper'
	);
	const handles = Array.from(
		wrapper?.querySelectorAll(
			':scope > .components-resizable-box__handle'
		) ?? []
	);
	return handles.map( ( handle ) => getComputedStyle( handle ).display );
}

describe( 'ResizableBox showHandle', () => {
	it( 'shows the handles of a box with `showHandle`', async () => {
		const { container } = await render(
			<ResizableBox defaultSize={ { width: 200, height: 200 } } />
		);
		const box = container.querySelector(
			'.components-resizable-box__container'
		) as Element;

		const displays = getHandleDisplays( box );
		expect( displays.length ).toBeGreaterThan( 0 );
		expect( displays.every( ( display ) => display === 'block' ) ).toBe(
			true
		);
	} );

	it( 'hides the handles of a nested box without `showHandle`', async () => {
		const { container } = await render(
			<ResizableBox
				className="outer"
				defaultSize={ { width: 400, height: 400 } }
			>
				<ResizableBox
					className="inner"
					showHandle={ false }
					defaultSize={ { width: 200, height: 200 } }
				/>
			</ResizableBox>
		);
		const outer = container.querySelector( '.outer' ) as Element;
		const inner = container.querySelector( '.inner' ) as Element;

		const outerDisplays = getHandleDisplays( outer );
		const innerDisplays = getHandleDisplays( inner );
		expect( outerDisplays.length ).toBeGreaterThan( 0 );
		expect( innerDisplays.length ).toBeGreaterThan( 0 );
		expect(
			outerDisplays.every( ( display ) => display === 'block' )
		).toBe( true );
		expect( innerDisplays.every( ( display ) => display === 'none' ) ).toBe(
			true
		);
	} );
} );
