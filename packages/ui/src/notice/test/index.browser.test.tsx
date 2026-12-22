import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { screen } from '@testing-library/react';
import '@wordpress/theme/design-tokens.css';
import * as Notice from '../index';

const NEUTRAL = 'rgb(1, 1, 1)';
const STRONG = 'rgb(2, 2, 2)';
const ERROR = 'rgb(3, 3, 3)';
const CUSTOM = 'rgb(4, 4, 4)';

/* eslint-disable @wordpress/no-setting-ds-tokens -- Some of these tokens have the same value, so this fixture gives them different ones. */
const tokens = {
	'--wpds-color-foreground-content-neutral': NEUTRAL,
	'--wpds-color-foreground-content-neutral-strong': STRONG,
	'--wpds-color-foreground-content-error': ERROR,
} as React.CSSProperties;
/* eslint-enable @wordpress/no-setting-ds-tokens */

const customColor = {
	'--wp-ui-notice-text-color': CUSTOM,
} as React.CSSProperties;

const getColor = ( text: string ) =>
	getComputedStyle( screen.getByText( text ) ).color;

describe( 'Notice colors', () => {
	it.each( [
		{ name: 'neutral', color: NEUTRAL, props: {} },
		{ name: 'error', color: ERROR, props: { intent: 'error' as const } },
		{ name: 'customized', color: CUSTOM, props: { style: customColor } },
	] )(
		'uses the text color of a $name notice for its title and description',
		async ( { props, color } ) => {
			await render(
				<div style={ tokens }>
					<Notice.Root { ...props }>
						<Notice.Title>Title</Notice.Title>
						<Notice.Description>Description</Notice.Description>
					</Notice.Root>
				</div>
			);

			expect( getColor( 'Title' ) ).toBe( color );
			expect( getColor( 'Description' ) ).toBe( color );
		}
	);
} );
