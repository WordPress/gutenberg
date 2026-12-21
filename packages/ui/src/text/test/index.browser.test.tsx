import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { screen } from '@testing-library/react';
import '@wordpress/theme/design-tokens.css';
import * as Notice from '../../notice';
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
			</div>
		);

		expect( getColor( 'Heading variant' ) ).toBe( STRONG );
		expect( getColor( 'Heading element' ) ).toBe( STRONG );
		expect( getColor( 'Body variant' ) ).toBe( INHERITED );
	} );

	it( 'uses the strong color for neutral notice titles and the intent color for others', async () => {
		await render(
			<div style={ style }>
				<Notice.Root>
					<Notice.Title>Neutral title</Notice.Title>
					<Notice.Description>Neutral description</Notice.Description>
				</Notice.Root>
				<Notice.Root intent="error">
					<Notice.Title>Error title</Notice.Title>
					<Notice.Description>Error description</Notice.Description>
				</Notice.Root>
			</div>
		);

		expect( getColor( 'Neutral title' ) ).toBe( STRONG );
		expect( getColor( 'Neutral description' ) ).toBe( NEUTRAL );
		expect( getColor( 'Error title' ) ).toBe(
			getColor( 'Error description' )
		);
	} );
} );
