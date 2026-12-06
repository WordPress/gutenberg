import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { screen, waitFor } from '@testing-library/react';
import SandBox from '..';

it( 'restores current content and metadata when a same-origin iframe moves', async () => {
	const props = {
		allowSameOrigin: true,
		title: 'Original title',
		styles: [ 'body{color:red}' ],
	};
	const view = await render(
		<SandBox { ...props } html="<p>Original content</p>" />
	);
	const iframe = screen.getByTitle< HTMLIFrameElement >( 'Original title' );
	await waitFor( () =>
		expect( iframe.contentDocument?.body.textContent ).toContain(
			'Original content'
		)
	);
	await view.rerender(
		<SandBox { ...props } html="<p>Current content</p>" />
	);
	await waitFor( () =>
		expect( iframe.contentDocument?.body.textContent ).toContain(
			'Current content'
		)
	);
	await view.rerender(
		<SandBox
			allowSameOrigin
			title="Current title"
			html="<p>Current content</p>"
			styles={ [ 'body{color:blue}' ] }
		/>
	);
	expect( iframe.contentDocument?.title ).toBe( 'Original title' );
	const parent = view.container;
	const target = document.createElement( 'div' );
	document.body.append( target );
	try {
		const loaded = new Promise( ( resolve ) =>
			iframe.addEventListener( 'load', resolve, { once: true } )
		);
		target.append( iframe );
		await loaded;
		await waitFor( () =>
			expect( iframe.contentDocument?.body.textContent ).toContain(
				'Current content'
			)
		);
		expect( iframe.contentDocument?.title ).toBe( 'Current title' );
		expect( iframe.contentDocument?.head.textContent ).toContain(
			'body{color:blue}'
		);
	} finally {
		parent.append( iframe );
		target.remove();
	}
} );

describe( 'viewport units', () => {
	// A 20px box, then a box sized by a stylesheet rule in viewport units. The
	// iframe's height attribute follows the content height measured inside it.
	const html =
		'<style>.stage { min-height: 50vh; }</style><div style="height: 20px"></div><div class="stage"></div>';

	// Fix the iframe's height with CSS, as the Custom HTML block's preview
	// pane does, so 50vh is half of 300px.
	const FixedHeightSandBox = ( props: {
		preserveViewportUnits?: boolean;
	} ) => (
		<>
			<style>{ '.fixed-height iframe { height: 300px; }' }</style>
			<div className="fixed-height">
				<SandBox html={ html } title="Viewport units" { ...props } />
			</div>
		</>
	);

	it( 'removes sizes in viewport units by default', async () => {
		await render( <FixedHeightSandBox /> );
		const iframe =
			screen.getByTitle< HTMLIFrameElement >( 'Viewport units' );

		await waitFor( () =>
			expect( iframe ).toHaveAttribute( 'height', '20' )
		);
	} );

	it( 'keeps sizes in viewport units with preserveViewportUnits', async () => {
		await render( <FixedHeightSandBox preserveViewportUnits /> );
		const iframe =
			screen.getByTitle< HTMLIFrameElement >( 'Viewport units' );

		await waitFor( () =>
			expect( iframe ).toHaveAttribute( 'height', '170' )
		);
	} );
} );
