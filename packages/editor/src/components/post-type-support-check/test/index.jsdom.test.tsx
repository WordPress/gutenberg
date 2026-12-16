import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { useSelect } from '@wordpress/data';
import PostTypeSupportCheck from '../';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

function setupUseSelectMock(
	postType: { supports?: Record< string, unknown > } | undefined
) {
	vi.mocked( useSelect ).mockImplementation( ( cb ) => {
		return ( cb as ( select: unknown ) => unknown )( () => ( {
			getPostType: () => postType,
			getEditedPostAttribute: () => 'post',
		} ) );
	} );
}

describe( 'PostTypeSupportCheck', () => {
	it( 'does not render its children when post type is not known', () => {
		setupUseSelectMock( undefined );

		const { container } = render(
			<PostTypeSupportCheck supportKeys="title">
				Supported
			</PostTypeSupportCheck>
		);

		expect( container ).not.toHaveTextContent( 'Supported' );
	} );

	it( 'does not render its children when post type is known and not supports', () => {
		setupUseSelectMock( {
			supports: {},
		} );
		const { container } = render(
			<PostTypeSupportCheck supportKeys="title">
				Supported
			</PostTypeSupportCheck>
		);

		expect( container ).not.toHaveTextContent( 'Supported' );
	} );

	it( 'does not crash when the post type has no `supports` object', () => {
		setupUseSelectMock( {} );
		const { container } = render(
			<PostTypeSupportCheck supportKeys="title">
				Supported
			</PostTypeSupportCheck>
		);

		expect( container ).not.toHaveTextContent( 'Supported' );
	} );

	it( 'renders its children when post type is known and supports', () => {
		setupUseSelectMock( {
			supports: {
				title: true,
			},
		} );
		const { container } = render(
			<PostTypeSupportCheck supportKeys="title">
				Supported
			</PostTypeSupportCheck>
		);

		expect( container ).toHaveTextContent( 'Supported' );
	} );

	it( 'renders its children if some of keys supported', () => {
		setupUseSelectMock( {
			supports: {
				title: true,
			},
		} );
		const { container } = render(
			<PostTypeSupportCheck supportKeys={ [ 'title', 'thumbnail' ] }>
				Supported
			</PostTypeSupportCheck>
		);

		expect( container ).toHaveTextContent( 'Supported' );
	} );

	it( 'does not render its children if none of keys supported', () => {
		setupUseSelectMock( {
			supports: {},
		} );
		const { container } = render(
			<PostTypeSupportCheck supportKeys={ [ 'title', 'thumbnail' ] }>
				Supported
			</PostTypeSupportCheck>
		);

		expect( container ).not.toHaveTextContent( 'Supported' );
	} );

	it( 'renders its children when post type supports a sub-feature', () => {
		setupUseSelectMock( {
			supports: {
				editor: [ [ 'block-comments' ] ],
			},
		} );
		const { container } = render(
			<PostTypeSupportCheck supportKeys="editor.block-comments">
				Supported
			</PostTypeSupportCheck>
		);

		expect( container ).toHaveTextContent( 'Supported' );
	} );

	it( 'renders its children when post type supports some of the sub-features', () => {
		setupUseSelectMock( {
			supports: {
				editor: [ [ 'block-comments' ] ],
				test: [
					{
						example: false,
					},
				],
			},
		} );
		const { container } = render(
			<PostTypeSupportCheck
				supportKeys={ [ 'editor.block-comments', 'test.example' ] }
			>
				Supported
			</PostTypeSupportCheck>
		);

		expect( container ).toHaveTextContent( 'Supported' );
	} );
} );
