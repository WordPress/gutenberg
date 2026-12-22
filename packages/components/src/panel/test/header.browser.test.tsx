import { expect, test } from 'vitest';
import { render } from 'vitest-browser-react';
import { screen } from '@testing-library/react';
import '@wordpress/theme/design-tokens.css';
import '../style.scss';
import Panel from '../';
import PanelHeader from '../header';

const STRONG = 'rgb(1, 2, 3)';
const INHERITED = 'rgb(4, 5, 6)';

test( 'the label uses the strong content color in a Panel and inherits its color elsewhere', async () => {
	await render(
		<div
			style={
				{
					// eslint-disable-next-line @wordpress/no-setting-ds-tokens -- This fixture supplies the token consumed by PanelHeader.
					'--wpds-color-foreground-content-neutral-strong': STRONG,
					color: INHERITED,
				} as React.CSSProperties
			}
		>
			<Panel header="In a panel">Content</Panel>
			<PanelHeader label="Standalone" />
		</div>
	);

	expect( getComputedStyle( screen.getByText( 'In a panel' ) ).color ).toBe(
		STRONG
	);
	expect( getComputedStyle( screen.getByText( 'Standalone' ) ).color ).toBe(
		INHERITED
	);
} );
