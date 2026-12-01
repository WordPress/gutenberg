import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import useInheritedBackgroundColor from '../use-inherited-background-color';

function TestTarget() {
	const ref = useInheritedBackgroundColor< HTMLDivElement >();
	return <div ref={ ref } data-testid="target" />;
}

describe( 'useInheritedBackgroundColor', () => {
	it( 'inherits background color from the immediate parent', () => {
		render(
			<div style={ { backgroundColor: 'rgb(240, 240, 240)' } }>
				<TestTarget />
			</div>
		);

		expect(
			screen
				.getByTestId( 'target' )
				.style.getPropertyValue( '--dataviews-inherited-background' )
		).toBe( 'rgb(240, 240, 240)' );
	} );

	it( 'walks past transparent and semi-transparent wrappers to find the nearest opaque ancestor', () => {
		render(
			<div style={ { backgroundColor: 'rgb(230, 235, 240)' } }>
				<div style={ { backgroundColor: 'rgba(0, 0, 0, 0.2)' } }>
					<div style={ { backgroundColor: 'transparent' } }>
						<div style={ { backgroundColor: 'rgba(0, 0, 0, 0)' } }>
							<TestTarget />
						</div>
					</div>
				</div>
			</div>
		);

		expect(
			screen
				.getByTestId( 'target' )
				.style.getPropertyValue( '--dataviews-inherited-background' )
		).toBe( 'rgb(230, 235, 240)' );
	} );

	it( 'leaves the custom property unset when all ancestors are transparent', () => {
		render(
			<div>
				<TestTarget />
			</div>
		);

		expect(
			screen
				.getByTestId( 'target' )
				.style.getPropertyValue( '--dataviews-inherited-background' )
		).toBe( '' );
	} );

	it( 'updates when an ancestor background color changes dynamically', async () => {
		render(
			<div
				data-testid="parent"
				style={ { backgroundColor: 'rgb(240, 240, 240)' } }
			>
				<TestTarget />
			</div>
		);

		const target = screen.getByTestId( 'target' );
		expect(
			target.style.getPropertyValue( '--dataviews-inherited-background' )
		).toBe( 'rgb(240, 240, 240)' );

		screen.getByTestId( 'parent' ).style.backgroundColor =
			'rgb(200, 210, 220)';

		await waitFor( () => {
			expect(
				target.style.getPropertyValue(
					'--dataviews-inherited-background'
				)
			).toBe( 'rgb(200, 210, 220)' );
		} );
	} );

	it( 'removes the custom property on unmount', () => {
		const { unmount } = render(
			<div style={ { backgroundColor: 'rgb(240, 240, 240)' } }>
				<TestTarget />
			</div>
		);

		const target = screen.getByTestId( 'target' );
		expect(
			target.style.getPropertyValue( '--dataviews-inherited-background' )
		).toBe( 'rgb(240, 240, 240)' );

		unmount();

		expect(
			target.style.getPropertyValue( '--dataviews-inherited-background' )
		).toBe( '' );
	} );
} );
