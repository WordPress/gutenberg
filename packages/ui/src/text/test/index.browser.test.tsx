import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { screen } from '@testing-library/react';
import '@wordpress/theme/design-tokens.css';
import { Text } from '../index';

const NEUTRAL = 'rgb(1, 1, 1)';
const STRONG = 'rgb(2, 2, 2)';
const INHERITED = 'rgb(3, 3, 3)';

/* eslint-disable @wordpress/no-setting-ds-tokens -- The two tokens have the same value, so this fixture gives them different ones. */
const style = {
	'--wpds-color-foreground-content-neutral': NEUTRAL,
	'--wpds-color-foreground-content-neutral-strong': STRONG,
	color: INHERITED,
} as React.CSSProperties;
/* eslint-enable @wordpress/no-setting-ds-tokens */

const getColor = ( text: string ) =>
	getComputedStyle( screen.getByText( text ) ).color;

describe( 'Text color', () => {
	it( 'uses the strong color for heading variants only', async () => {
		await render(
			<div style={ style }>
				<Text variant="heading-md">Heading variant</Text>
				<Text variant="heading-md" render={ <h2 /> }>
					Heading element
				</Text>
				<Text>Body variant</Text>
				<Text render={ <h2 /> }>Body heading element</Text>
			</div>
		);

		expect( getColor( 'Heading variant' ) ).toBe( STRONG );
		expect( getColor( 'Heading element' ) ).toBe( STRONG );
		expect( getColor( 'Body variant' ) ).toBe( INHERITED );
		expect( getColor( 'Body heading element' ) ).toBe( NEUTRAL );
	} );
} );
