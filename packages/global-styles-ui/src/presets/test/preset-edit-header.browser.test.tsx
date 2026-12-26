import { render } from 'vitest-browser-react';
import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { Navigator } from '@wordpress/components';
import PresetEditHeader from '../preset-edit-header';
import '../../style.scss';

describe( 'PresetEditHeader', () => {
	it( 'keeps the options menu inside a narrow panel with a long description', async () => {
		await render(
			// The width of the editor's Styles sidebar.
			<div data-testid="panel" style={ { width: 280 } }>
				<Navigator initialPath="/">
					<Navigator.Screen path="/">
						<PresetEditHeader
							title="Additional CSS"
							description="You can add custom CSS to further customize the appearance and layout of your site."
							menuLabel="CSS options"
							menuItems={ [
								{ label: 'Reset', onClick: () => {} },
							] }
						/>
					</Navigator.Screen>
				</Navigator>
			</div>
		);

		const panel = page.getByTestId( 'panel' ).element();
		const button = page
			.getByRole( 'button', { name: 'CSS options' } )
			.element();

		expect( button.getBoundingClientRect().right ).toBeLessThanOrEqual(
			panel.getBoundingClientRect().right
		);
	} );
} );
