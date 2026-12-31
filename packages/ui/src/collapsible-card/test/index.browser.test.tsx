import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { screen } from '@testing-library/react';
import '@wordpress/theme/design-tokens.css';
import * as CollapsibleCard from '../index';
import { Text } from '../../text';

const getTextStyle = ( text: string ) => {
	const { color, fontSize, fontWeight } = getComputedStyle(
		screen.getByText( text )
	);
	return { color, fontSize, fontWeight };
};

describe( 'CollapsibleCard.Header', () => {
	it( 'looks the same when rendered as a heading element', async () => {
		await render(
			<>
				<style>{ `h2 { color: red; font-size: 40px; }` }</style>
				<CollapsibleCard.Root style={ { color: 'rgb(1, 2, 3)' } }>
					<CollapsibleCard.Header>
						<span>Default</span>
					</CollapsibleCard.Header>
				</CollapsibleCard.Root>
				<CollapsibleCard.Root style={ { color: 'rgb(1, 2, 3)' } }>
					<CollapsibleCard.Header render={ <h2 /> }>
						<span>Heading</span>
					</CollapsibleCard.Header>
				</CollapsibleCard.Root>
			</>
		);

		expect( getTextStyle( 'Heading' ) ).toEqual(
			getTextStyle( 'Default' )
		);
	} );

	it( 'does not change the look of headings inside it', async () => {
		await render(
			<>
				<Text variant="heading-lg" render={ <h3 /> }>
					Outside
				</Text>
				<CollapsibleCard.Root style={ { color: 'rgb(1, 2, 3)' } }>
					<CollapsibleCard.Header>
						<Text variant="heading-lg" render={ <h3 /> }>
							Inside
						</Text>
					</CollapsibleCard.Header>
				</CollapsibleCard.Root>
			</>
		);

		expect( getTextStyle( 'Inside' ) ).toEqual( getTextStyle( 'Outside' ) );
	} );
} );
