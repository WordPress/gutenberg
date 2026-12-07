import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { store as coreStore } from '@wordpress/core-data';
import { useCopyToClipboard } from '@wordpress/compose';
import { useDispatch, useSelect } from '@wordpress/data';
import PostURL from '../';
import PostURLLabel, { usePostURLLabel } from '../label';
import { store as editorStore } from '../../../store';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
	useDispatch: vi.fn(),
} ) );

vi.mock( import( '@wordpress/compose' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useCopyToClipboard: vi.fn( () => vi.fn() ) as never,
} ) );

const mockedUseSelect = useSelect as Mock;
const mockedUseDispatch = useDispatch as Mock;
const mockedUseCopyToClipboard = useCopyToClipboard as Mock;

function setupStores( {
	permalink = null,
	editedPostSlug = '',
	postLink = 'https://example.com/?p=1',
}: {
	permalink?: string | null;
	editedPostSlug?: string;
	postLink?: string;
} = {} ) {
	const storeMap = new Map< unknown, Record< string, unknown > >( [
		[
			editorStore,
			{
				getCurrentPost: () => ( {
					_links: { 'wp:action-publish': true },
					link: postLink,
				} ),
				getCurrentPostType: () => 'post',
				getPermalinkParts: () => ( {
					prefix: 'https://example.com/',
					postName: editedPostSlug,
					suffix: '/',
				} ),
				isPermalinkEditable: () => true,
				getEditedPostSlug: () => editedPostSlug,
				getPermalink: () => permalink,
			},
		],
		[
			coreStore,
			{
				getPostType: () => ( {
					labels: { view_item: 'View Post' },
				} ),
			},
		],
	] );

	mockedUseSelect.mockImplementation( ( callback ) =>
		callback( ( store: unknown ) => storeMap.get( store ) ?? {} )
	);
	mockedUseDispatch.mockImplementation( () => ( {
		editPost: vi.fn(),
		createNotice: vi.fn(),
	} ) );
}

describe( 'PostURLLabel / usePostURLLabel', () => {
	it( 'returns an empty string instead of "null" when getPermalink returns null', () => {
		setupStores( { permalink: null } );

		let labelResult: string | undefined;
		function Probe() {
			labelResult = usePostURLLabel();
			return <PostURLLabel />;
		}

		const { container } = render( <Probe /> );

		expect( labelResult ).toBe( '' );
		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'decodes and formats the permalink when available', () => {
		setupStores( {
			permalink:
				'https://example.com/%D0%BF%D1%80%D0%B8%D0%B2%D0%B5%D1%82/',
		} );

		const { container } = render( <PostURLLabel /> );

		expect( container ).toHaveTextContent( 'example.com/привет/' );
	} );
} );

describe( 'PostURL', () => {
	it( 'does not decode null into "null" when getPermalink returns null', () => {
		setupStores( { permalink: null, editedPostSlug: '' } );
		mockedUseCopyToClipboard.mockClear();

		render( <PostURL /> );

		const link = screen
			.getAllByRole( 'link' )
			.find(
				( element ) =>
					element.getAttribute( 'href' ) ===
					'https://example.com/?p=1'
			);
		expect( link ).toBeDefined();
		expect( link ).not.toHaveTextContent( 'null' );
		expect( mockedUseCopyToClipboard ).toHaveBeenCalledWith(
			'',
			expect.any( Function )
		);
	} );

	it( 'decodes an encoded permalink when the post has no slug', () => {
		setupStores( {
			permalink:
				'https://example.com/%D0%BF%D1%80%D0%B8%D0%B2%D0%B5%D1%82/',
			editedPostSlug: '',
		} );

		render( <PostURL /> );

		expect(
			screen.getByRole( 'link', { name: /example\.com\/привет/ } )
		).toHaveTextContent( 'https://example.com/привет/' );
	} );
} );
