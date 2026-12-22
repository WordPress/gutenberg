import { expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { ThemeProvider } from '../theme-provider';
// Don't import `design-tokens.css` here. These tests stand for a page with the
// stylesheet of an older WordPress, which has no rule for older providers.

const CONTENT = '--wpds-color-foreground-content-neutral';
const STRONG = '--wpds-color-foreground-content-neutral-strong';

it.each( [ { isRoot: false }, { isRoot: true } ] )(
	'keeps heading text readable in an older provider inside a current one ($isRoot)',
	async ( { isRoot } ) => {
		await render(
			<ThemeProvider
				color={ { background: '#1e1e1e' } }
				isRoot={ isRoot }
			>
				{ /* The wrapper of a provider published before the strong token. `Dialog` and `Popover` popups of older `@wordpress/ui` versions render one. */ }
				<div
					data-wpds-corner-radius="subtle"
					style={ { [ CONTENT ]: '#1e1e1e' } as React.CSSProperties }
				>
					<span style={ { color: `var(${ STRONG })` } }>Heading</span>
				</div>
			</ThemeProvider>
		);

		expect( screen.getByText( 'Heading' ) ).toHaveStyle( {
			color: 'rgb(30, 30, 30)',
		} );
	}
);
