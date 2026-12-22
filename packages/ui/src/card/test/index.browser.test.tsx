import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { screen } from '@testing-library/react';
import '@wordpress/theme/design-tokens.css';
import * as Card from '../index';

const STRONG = 'rgb(1, 1, 1)';

describe( 'Card.Title', () => {
	it( 'uses the strong content color without a heading element', async () => {
		await render(
			<div
				style={
					{
						// eslint-disable-next-line @wordpress/no-setting-ds-tokens -- The strong and normal tokens have the same value, so this fixture gives the strong one its own.
						'--wpds-color-foreground-content-neutral-strong':
							STRONG,
					} as React.CSSProperties
				}
			>
				<Card.Root>
					<Card.Header>
						<Card.Title>Title</Card.Title>
					</Card.Header>
				</Card.Root>
			</div>
		);

		expect( getComputedStyle( screen.getByText( 'Title' ) ).color ).toBe(
			STRONG
		);
	} );
} );
