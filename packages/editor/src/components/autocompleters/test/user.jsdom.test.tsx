import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { getUserLabel } from '../user';

describe( 'user', () => {
	describe( 'getUserLabel', () => {
		it( 'should return user details fragment', () => {
			const user = {
				name: 'Smithers Jones',
				slug: 'userSlug',
				avatar_urls: { 24: 'http://my.avatar' },
			};
			const userLabel = getUserLabel( user );
			const { container } = render( userLabel );
			const { container: expected } = render(
				<>
					<img
						className="editor-autocompleters__user-avatar"
						alt=""
						src="http://my.avatar"
					/>
					<span className="editor-autocompleters__user-name">
						Smithers Jones
					</span>
					<span className="editor-autocompleters__user-slug">
						userSlug
					</span>
				</>
			);
			expect( container.innerHTML ).toBe( expected.innerHTML );
		} );
		it( 'should return user details fragment without default avatar dashicon if avatar_urls array not set', () => {
			const user = {
				name: 'Smithers Jones',
				slug: 'userSlug',
			};
			const userLabel = getUserLabel( user );
			const { container } = render( userLabel );
			const { container: expected } = render(
				<>
					<span className="editor-autocompleters__no-avatar"></span>
					<span className="editor-autocompleters__user-name">
						Smithers Jones
					</span>
					<span className="editor-autocompleters__user-slug">
						userSlug
					</span>
				</>
			);
			expect( container.innerHTML ).toBe( expected.innerHTML );
		} );

		it( 'should highlight the search term in the name and the slug', () => {
			const { container } = render(
				getUserLabel(
					{ name: 'Smithers Jones', slug: 'smithers' },
					'smi'
				)
			);

			expect(
				// The `mark` role is not officially supported yet.
				// eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
				Array.from( container.querySelectorAll( 'mark' ) ).map(
					( mark ) => mark.textContent
				)
			).toEqual( [ 'Smi', 'smi' ] );
		} );
	} );
} );
