import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from '@wordpress/element';
import { Link } from '../index';

describe( 'Link', () => {
	it( 'forwards ref', () => {
		const ref = createRef< HTMLAnchorElement >();

		render(
			<Link ref={ ref } href="/">
				Home
			</Link>
		);

		expect( ref.current ).toBeInstanceOf( HTMLAnchorElement );
	} );

	it( 'calls onClick when clicked (often used for analytics tracking)', async () => {
		const user = userEvent.setup();
		const onClick = vi.fn(
			( event: React.MouseEvent< HTMLAnchorElement > ) =>
				event.preventDefault()
		);

		render(
			<Link href="/page" onClick={ onClick }>
				Go to page
			</Link>
		);

		await user.click( screen.getByRole( 'link', { name: 'Go to page' } ) );

		expect( onClick ).toHaveBeenCalledTimes( 1 );
	} );

	describe( 'openInNewTab', () => {
		it( 'sets target="_blank" when true', () => {
			render(
				<Link href="https://example.com" openInNewTab>
					External
				</Link>
			);

			expect( screen.getByRole( 'link' ) ).toHaveAttribute(
				'target',
				'_blank'
			);
		} );

		it( 'does not set target="_blank" when false', () => {
			render( <Link href="https://example.com">External</Link> );

			expect( screen.getByRole( 'link' ) ).not.toHaveAttribute(
				'target'
			);
		} );

		it( 'renders an accessible arrow indicator', () => {
			render(
				<Link href="https://example.com" openInNewTab>
					External
				</Link>
			);

			expect(
				screen.getByLabelText( '(opens in a new tab)' )
			).toBeVisible();
		} );

		it( 'keeps unstyled link text directly on the anchor', () => {
			render(
				<Link
					href="https://example.com"
					openInNewTab
					variant="unstyled"
				>
					External
				</Link>
			);

			expect( screen.getByText( 'External' ) ).toBe(
				screen.getByRole( 'link' )
			);
		} );

		it( 'includes the new tab notice in the link name', () => {
			render(
				<Link href="https://example.com" openInNewTab>
					External
				</Link>
			);

			expect(
				screen.getByRole( 'link', {
					// TODO: jsdom-only name; browsers separate the notice with a space.
					name: 'External(opens in a new tab)',
				} )
			).toBeVisible();
		} );

		it( 'treats target="_blank" as opening in a new tab', () => {
			render(
				<Link href="https://example.com" target="_blank">
					External
				</Link>
			);

			expect(
				screen.getByRole( 'link', {
					// TODO: jsdom-only name; browsers separate the notice with a space.
					name: 'External(opens in a new tab)',
				} )
			).toHaveAttribute( 'target', '_blank' );
		} );

		it( 'treats target="_BLANK" as opening in a new tab', () => {
			render(
				<Link href="https://example.com" target="_BLANK">
					External
				</Link>
			);

			expect(
				screen.getByRole( 'link', {
					// TODO: jsdom-only name; browsers separate the notice with a space.
					name: 'External(opens in a new tab)',
				} )
			).toHaveAttribute( 'target', '_BLANK' );
		} );

		it( 'forwards a named target without adding a new tab notice', () => {
			render(
				<Link href="https://example.com" target="wp-preview-123">
					Preview
				</Link>
			);

			expect(
				screen.getByRole( 'link', { name: 'Preview' } )
			).toHaveAttribute( 'target', 'wp-preview-123' );
			expect(
				screen.queryByLabelText( '(opens in a new tab)' )
			).not.toBeInTheDocument();
		} );

		it( 'preserves an explicit target when openInNewTab is true', () => {
			render(
				<Link
					href="https://example.com"
					target="wp-preview-123"
					openInNewTab
				>
					Preview
				</Link>
			);

			expect(
				screen.getByRole( 'link', {
					// TODO: jsdom-only name; browsers separate the notice with a space.
					name: 'Preview(opens in a new tab)',
				} )
			).toHaveAttribute( 'target', 'wp-preview-123' );
		} );

		it.each( [ '_self', '_parent', '_top', '_SELF' ] )(
			'lets target="%s" remove the new tab notice',
			( target ) => {
				render(
					<Link
						href="https://example.com"
						target={ target }
						openInNewTab
					>
						Docs
					</Link>
				);

				expect(
					screen.getByRole( 'link', { name: 'Docs' } )
				).toHaveAttribute( 'target', target );
				expect(
					screen.queryByLabelText( '(opens in a new tab)' )
				).not.toBeInTheDocument();
			}
		);

		it( 'describes a link named with aria-label as opening in a new tab', () => {
			render(
				<Link
					href="https://example.com"
					aria-label="WordPress docs"
					aria-describedby="extra"
					openInNewTab
				>
					Docs
				</Link>
			);
			render( <p id="extra">Read the handbook.</p> );

			expect(
				screen.getByRole( 'link', {
					name: 'WordPress docs',
					description: 'Read the handbook. (opens in a new tab)',
				} )
			).toBeVisible();
		} );

		it( 'describes a link named with aria-labelledby as opening in a new tab', () => {
			render(
				<>
					<span id="name">WordPress docs</span>
					<Link
						href="https://example.com"
						aria-labelledby="name"
						openInNewTab
					>
						Docs
					</Link>
				</>
			);

			expect(
				screen.getByRole( 'link', {
					name: 'WordPress docs',
					description: '(opens in a new tab)',
				} )
			).toBeVisible();
		} );

		it.each( [
			[ 'aria-description', { 'aria-description': 'PDF, 8 MB' } ],
			[ 'title', { title: 'PDF, 8 MB' } ],
		] )(
			'keeps the description from %s together with the new tab notice',
			( _, descriptionProps ) => {
				render(
					<Link
						href="https://example.com"
						aria-label="WordPress docs"
						openInNewTab
						{ ...descriptionProps }
					>
						Docs
					</Link>
				);

				expect(
					screen.getByRole( 'link', {
						name: 'WordPress docs',
						description: 'PDF, 8 MB (opens in a new tab)',
					} )
				).toBeVisible();
			}
		);

		it( 'keeps the title description when aria-describedby is blank', () => {
			render(
				<Link
					href="https://example.com"
					aria-label="WordPress docs"
					aria-describedby=" "
					title="PDF, 8 MB"
					openInNewTab
				>
					Docs
				</Link>
			);

			expect(
				screen.getByRole( 'link', {
					name: 'WordPress docs',
					description: 'PDF, 8 MB (opens in a new tab)',
				} )
			).toBeVisible();
		} );

		it( 'lets an empty aria-description replace the title description', () => {
			render(
				<Link
					href="https://example.com"
					aria-label="WordPress docs"
					aria-description=""
					title="PDF, 8 MB"
					openInNewTab
				>
					Docs
				</Link>
			);

			expect(
				screen.getByRole( 'link', {
					name: 'WordPress docs',
					description: '(opens in a new tab)',
				} )
			).toBeVisible();
		} );

		it( 'does not repeat the notice in a name that includes the link content', () => {
			render(
				<>
					<Link
						id="docs"
						href="https://example.com"
						aria-labelledby="docs extra"
						openInNewTab
					>
						Docs
					</Link>
					<span id="extra">for developers</span>
				</>
			);

			expect(
				screen.getByRole( 'link', {
					name: 'Docs for developers',
					description: '(opens in a new tab)',
				} )
			).toBeVisible();
		} );

		it( 'does not describe a link without an explicit name', () => {
			render(
				<Link href="https://example.com" openInNewTab>
					Docs
				</Link>
			);

			expect( screen.getByRole( 'link' ) ).not.toHaveAttribute(
				'aria-describedby'
			);
		} );
	} );
} );
