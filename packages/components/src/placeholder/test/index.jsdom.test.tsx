import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useResizeObserver } from '@wordpress/compose';
import { createRef } from '@wordpress/element';
import { SVG, Path } from '@wordpress/primitives';
import { speak } from '@wordpress/a11y';
import BasePlaceholder from '../';
import type { WordPressComponentProps } from '../../context';
import type { PlaceholderProps } from '../types';

vi.mock( import( '@wordpress/compose' ), async ( importOriginal ) => {
	const original = await importOriginal();
	return {
		...original,
		useResizeObserver: vi.fn(
			() => []
		) as unknown as typeof original.useResizeObserver,
	};
} );

/**
 * Test icon that can be queried by `getByTestId`
 */
const testIcon = (
	<SVG data-testid="icon">
		<Path />
	</SVG>
);

const Placeholder = (
	props: Omit<
		WordPressComponentProps< PlaceholderProps, 'div', false >,
		'ref'
	>
) => <BasePlaceholder data-testid="placeholder" { ...props } />;

const getPlaceholder = () => screen.getByTestId( 'placeholder' );

vi.mock( import( '@wordpress/a11y' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	speak: vi.fn(),
} ) );
const mockedUseResizeObserver = vi.mocked( useResizeObserver );
const mockedSpeak = vi.mocked( speak );

describe( 'Placeholder', () => {
	beforeEach( () => {
		mockedUseResizeObserver.mockReturnValue( [
			<div key="1" />,
			{ width: 320, height: null },
		] );
		mockedSpeak.mockReset();
	} );

	describe( 'basic rendering', () => {
		it( 'should by default render label section and content section.', () => {
			render( <Placeholder /> );
			const placeholder = getPlaceholder();

			expect( placeholder ).toHaveClass( 'components-placeholder' );

			// Test for empty label. When the label is empty, the only way to
			// query the div is with `querySelector`.
			// eslint-disable-next-line testing-library/no-node-access
			const label = placeholder.querySelector(
				'.components-placeholder__label'
			);
			expect( label ).toBeInTheDocument();
			expect( label ).toBeEmptyDOMElement();

			// Test for non existent instructions. When the instructions is
			// empty, the only way to query the div is with `querySelector`.
			// eslint-disable-next-line testing-library/no-node-access
			const placeholderInstructions = placeholder.querySelector(
				'.components-placeholder__instructions'
			);
			expect( placeholderInstructions ).not.toBeInTheDocument();

			// Test for empty content. When the content is empty,
			// the only way to query the div is with `querySelector`
			// eslint-disable-next-line testing-library/no-node-access
			const placeholderFieldset = placeholder.querySelector(
				'.components-placeholder__fieldset'
			);
			expect( placeholderFieldset ).toBeInTheDocument();
			expect( placeholderFieldset ).toBeEmptyDOMElement();
		} );

		it( 'should render an Icon in the label section', () => {
			render( <Placeholder icon={ testIcon } /> );

			const placeholder = getPlaceholder();
			const icon = within( placeholder ).getByTestId( 'icon' );
			// eslint-disable-next-line testing-library/no-node-access
			expect( icon.parentNode ).toHaveClass(
				'components-placeholder__label'
			);
			expect( icon ).toBeInTheDocument();
		} );

		it( 'should render a label section', () => {
			const label = 'WordPress';
			render( <Placeholder label={ label } /> );
			const placeholderLabel = screen.getByText( label );

			expect( placeholderLabel ).toHaveClass(
				'components-placeholder__label'
			);
			expect( placeholderLabel ).toBeInTheDocument();
		} );

		it( 'should display content from the children property', () => {
			const content = 'Placeholder content';
			render( <Placeholder>{ content }</Placeholder> );
			const placeholder = screen.getByText( content );

			expect( placeholder ).toBeInTheDocument();
			expect( placeholder ).toHaveTextContent( content );
		} );

		it( 'should display instructions when provided', () => {
			const instructions = 'Choose an option.';
			render(
				<Placeholder instructions={ instructions }>
					<div>Placeholder content</div>
				</Placeholder>
			);
			const placeholder = getPlaceholder();
			const instructionsContainer =
				within( placeholder ).getByText( instructions );

			expect( instructionsContainer ).toBeInTheDocument();
		} );

		it( 'should add an additional className to the top container', () => {
			render( <Placeholder className="wp-placeholder" /> );
			const placeholder = getPlaceholder();

			expect( placeholder ).toHaveClass( 'components-placeholder' );
			expect( placeholder ).toHaveClass( 'wp-placeholder' );
		} );

		it( 'should add additional props to the top level container', () => {
			render( <Placeholder data-test="test" /> );
			const placeholder = getPlaceholder();

			expect( placeholder ).toHaveAttribute( 'data-test', 'test' );
		} );

		it( 'should pass the ref to the top level container', () => {
			const ref = createRef< HTMLDivElement >();
			render( <BasePlaceholder ref={ ref } data-testid="placeholder" /> );

			expect( ref.current ).toBe( getPlaceholder() );
		} );
	} );

	describe( 'instructions announcement', () => {
		const instructions = 'Awesome block placeholder instructions.';

		it( 'should not announce instructions when focus is elsewhere', () => {
			render( <Placeholder instructions={ instructions } /> );

			expect( speak ).not.toHaveBeenCalled();
		} );

		it( 'should announce instructions only the first time focus moves inside', async () => {
			const user = userEvent.setup();
			render(
				<>
					<Placeholder instructions={ instructions }>
						<button>Inside</button>
					</Placeholder>
					<button>Outside</button>
				</>
			);
			expect( speak ).not.toHaveBeenCalled();

			await user.click(
				screen.getByRole( 'button', { name: 'Inside' } )
			);
			await user.click(
				screen.getByRole( 'button', { name: 'Outside' } )
			);
			await user.click(
				screen.getByRole( 'button', { name: 'Inside' } )
			);

			expect( speak ).toHaveBeenCalledTimes( 1 );
			expect( speak ).toHaveBeenCalledWith( instructions );
		} );

		it( 'should announce instructions when its focusable container receives focus', async () => {
			const user = userEvent.setup();
			render(
				<div role="document" tabIndex={ 0 }>
					<Placeholder instructions={ instructions } />
				</div>
			);
			expect( speak ).not.toHaveBeenCalled();

			await user.tab();

			expect( screen.getByRole( 'document' ) ).toHaveFocus();
			expect( speak ).toHaveBeenCalledTimes( 1 );
			expect( speak ).toHaveBeenCalledWith( instructions );
		} );

		it( 'should announce instructions when it appears in a container that already has focus', async () => {
			const user = userEvent.setup();
			const { rerender } = render(
				<div role="document" tabIndex={ 0 } />
			);
			await user.tab();

			rerender(
				<div role="document" tabIndex={ 0 }>
					<Placeholder instructions={ instructions } />
				</div>
			);

			expect( speak ).toHaveBeenCalledTimes( 1 );
			expect( speak ).toHaveBeenCalledWith( instructions );
		} );
	} );

	describe( 'resize aware', () => {
		it( 'should not assign modifier class in first-pass `null` width from `useResizeObserver`', () => {
			mockedUseResizeObserver.mockReturnValue( [
				<div key="1" />,
				{ width: 480, height: null },
			] );

			render( <Placeholder /> );
			const placeholder = getPlaceholder();

			expect( placeholder ).toHaveClass( 'is-large' );
			expect( placeholder ).not.toHaveClass( 'is-medium' );
			expect( placeholder ).not.toHaveClass( 'is-small' );
		} );

		it( 'should assign modifier class', () => {
			mockedUseResizeObserver.mockReturnValue( [
				<div key="1" />,
				{ width: null, height: null },
			] );

			render( <Placeholder /> );
			const placeholder = getPlaceholder();

			expect( placeholder ).not.toHaveClass( 'is-large' );
			expect( placeholder ).not.toHaveClass( 'is-medium' );
			expect( placeholder ).not.toHaveClass( 'is-small' );
		} );
	} );
} );
