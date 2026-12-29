import { beforeEach, describe, expect, it, test, vi, type Mock } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useSelect } from '@wordpress/data';
import {
	computeDisplayUrl,
	computeBadges,
	isHomepage,
	useLinkPreview,
} from '../link-picker';
import type { unlock } from '../../lock-unlock';
// Mock useRemoteUrlData from block-editor
const mockUseRemoteUrlData = vi.fn();

vi.mock( import( '@wordpress/block-editor' ), () => ( {
	privateApis: {},
} ) );

// Mock the unlock function to return useRemoteUrlData, isHashLink, and isRelativePath
vi.mock( import( '../../lock-unlock' ), () => ( {
	unlock: ( () => ( {
		useRemoteUrlData: ( ...args: unknown[] ) =>
			mockUseRemoteUrlData( ...args ),
		isHashLink: ( url?: string ) => url?.startsWith( '#' ),
		isRelativePath: ( url?: string ) =>
			url?.startsWith( '/' ) && ! url?.startsWith( '//' ),
	} ) ) as typeof unlock,
} ) );

// Mock @wordpress/data
vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

describe( 'computeDisplayUrl', () => {
	describe( 'external links', () => {
		test.each( [
			[ 'www.test.com', 'URLs without protocol' ],
			[ 'google.com', 'domain-only URLs without protocol' ],
			[ 'https://google.com', 'external URLs' ],
			[ 'https://google.com/search', 'external URLs with paths' ],
		] )( 'should mark %s as external (%s)', ( url ) => {
			const result = computeDisplayUrl( { linkUrl: url } );
			expect( result ).toEqual( {
				displayUrl: url,
				isExternal: true,
			} );
		} );

		test.each( [
			[ 'www.test.com', 'URLs without protocol' ],
			[ 'google.com', 'domain-only URLs without protocol' ],
			[ 'https://google.com', 'external URLs' ],
			[ 'https://google.com/search', 'external URLs with paths' ],
		] )(
			'should mark %s as external regardless of other attributes (%s)',
			( url ) => {
				const result = computeDisplayUrl( { linkUrl: url } );
				expect( result.isExternal ).toBe( true );
			}
		);
	} );

	describe( 'internal links', () => {
		it( 'should mark relative paths as internal', () => {
			const result = computeDisplayUrl( { linkUrl: '/page' } );
			expect( result.isExternal ).toBe( false );
		} );

		it( 'should mark anchor links as internal', () => {
			const result = computeDisplayUrl( { linkUrl: '#section' } );
			expect( result.isExternal ).toBe( false );
		} );

		it( 'should treat same-origin URLs as internal', () => {
			const result = computeDisplayUrl( {
				linkUrl: 'https://example.com/my-page',
				homeUrl: 'https://example.com',
			} );
			expect( result.isExternal ).toBe( false );
		} );

		it( 'should treat same-origin URLs as internal when homeUrl includes a path', () => {
			const result = computeDisplayUrl( {
				linkUrl: 'https://example.com/my-page',
				homeUrl: 'https://example.com/blog',
			} );
			expect( result.isExternal ).toBe( false );
			expect( result.displayUrl ).toBe( '/my-page' );
		} );

		it( 'should treat http and https to same host as internal (compare by host, not origin)', () => {
			const result = computeDisplayUrl( {
				linkUrl: 'http://example.com/my-page',
				homeUrl: 'https://example.com',
			} );
			expect( result.isExternal ).toBe( false );
			expect( result.displayUrl ).toBe( '/my-page' );
		} );
	} );

	describe( 'special protocols and edge cases', () => {
		test.each( [
			[ 'mailto:test@example.com', 'mailto:test@example.com', true ],
			[ 'tel:5555555', 'tel:5555555', true ],
		] )(
			'should mark %s as external',
			( url, expectedDisplay, expectedExternal ) => {
				const result = computeDisplayUrl( { linkUrl: url } );
				expect( result ).toEqual( {
					displayUrl: expectedDisplay,
					isExternal: expectedExternal,
				} );
			}
		);

		test.each< [ string | null, string ] >( [
			[ '', 'empty URL' ],
			[ null, 'null URL' ],
		] )( 'should handle %s', ( url ) => {
			const result = computeDisplayUrl( { linkUrl: url } );
			expect( result ).toEqual( {
				displayUrl: '',
				isExternal: false,
			} );
		} );
	} );
} );

describe( 'isHomepage', () => {
	const host = 'homepage.com';
	const homeUrl = 'https://' + host;

	test.each( [
		[ '/', homeUrl ],
		[ '/', undefined ],
	] )( 'should return true for root path "%s"', ( url, homeUrlParam ) => {
		expect( isHomepage( url, homeUrlParam ) ).toBe( true );
	} );

	// Check combinations of http/s and trailing slash
	test.each( [
		[ `http://${ host }`, homeUrl ],
		[ `https://${ host }`, homeUrl ],
		[ `http://${ host }/`, homeUrl ],
		[ `https://${ host }/`, homeUrl ],
	] )( 'should return true for site URL "%s"', ( url ) => {
		expect( isHomepage( url, homeUrl ) ).toBe( true );
	} );

	test.each( [
		[ '', homeUrl ],
		[ `https://${ host }`, '' ],
		[ `https://${ host }`, undefined ],
	] )(
		'should return false when url or homeUrl is empty and not a / path',
		( url, homeUrlParam ) => {
			expect( isHomepage( url, homeUrlParam ) ).toBe( false );
		}
	);

	const subdomain = 'sub.' + host;
	test.each( [
		[ false, `http://${ subdomain }/`, homeUrl ],
		[ false, `https://${ subdomain }`, homeUrl ],
		[ true, `http://${ subdomain }/`, `https://${ subdomain }` ],
		[ true, `https://${ subdomain }`, `https://${ subdomain }` ],
	] )(
		'should return %s for subdomain (url=%s, homeUrl=%s)',
		( expected, url, homeUrlParam ) => {
			expect( isHomepage( url, homeUrlParam ) ).toBe( expected );
		}
	);

	const path = '/wordpress';
	const subdirHomeUrl = 'https://' + host + path;

	test.each( [
		[ `https://${ host }${ path }`, subdirHomeUrl ],
		[ `https://${ host }${ path }/`, subdirHomeUrl ],
		[ `http://${ host }${ path }`, subdirHomeUrl ],
		[ `http://${ host }${ path }/`, subdirHomeUrl ],
	] )( 'should return true for subdirectory homepage "%s"', ( url ) => {
		expect( isHomepage( url, subdirHomeUrl ) ).toBe( true );
	} );

	test.each( [
		[ `https://${ host }/page`, homeUrl ],
		[ '/page', homeUrl ],
		[ `https://${ host }`, subdirHomeUrl ],
		[ `https://${ host }/`, subdirHomeUrl ],
		[ `https://${ host }${ path }/page`, subdirHomeUrl ],
	] )( 'should return false for non-homepage "%s"', ( url, homeUrlParam ) => {
		expect( isHomepage( url, homeUrlParam ) ).toBe( false );
	} );

	// Draft and plain-permalink links share the site root's pathname.
	test.each( [
		[ '/?page_id=123', homeUrl ],
		[ '/?p=123', homeUrl ],
		[ `https://${ host }/?page_id=123`, homeUrl ],
		[ `https://${ host }?p=123`, homeUrl ],
		[ `https://${ host }/?post_type=book&p=123`, homeUrl ],
		[ `https://${ host }${ path }/?page_id=123`, subdirHomeUrl ],
		[ `https://${ host }${ path }?p=123`, subdirHomeUrl ],
	] )(
		'should return false for plain permalink "%s"',
		( url, homeUrlParam ) => {
			expect( isHomepage( url, homeUrlParam ) ).toBe( false );
		}
	);

	test.each( [
		[ `https://${ host }/?cat=4`, homeUrl ],
		[ `https://${ host }/?s=hello`, homeUrl ],
		[ `https://${ host }/?lang=fr&page_id=123`, homeUrl ],
	] )(
		'should return false for query string that loads other content "%s"',
		( url, homeUrlParam ) => {
			expect( isHomepage( url, homeUrlParam ) ).toBe( false );
		}
	);

	test.each( [
		[ '#top', homeUrl ],
		[ '?some=param', homeUrl ],
		[ '/#top', homeUrl ],
		[ '/?some=param', homeUrl ],
		[ `https://${ host }/#top`, homeUrl ],
		[ `https://${ host }/?lang=fr`, homeUrl ],
		[ `https://${ host }?utm_source=newsletter#top`, homeUrl ],
		[ `https://${ host }${ path }/?lang=fr`, subdirHomeUrl ],
		[ `https://${ host }${ path }#top`, subdirHomeUrl ],
	] )(
		'should return true for homepage with other query string or fragment "%s"',
		( url, homeUrlParam ) => {
			expect( isHomepage( url, homeUrlParam ) ).toBe( true );
		}
	);
} );

describe( 'computeBadges', () => {
	describe( 'kind badges', () => {
		it( 'should show "External link" badge for external links', () => {
			const badges = computeBadges( {
				url: 'https://google.com',
				isExternal: true,
			} );

			expect( badges ).toContainEqual( {
				label: 'External link',
				intent: 'none',
			} );
		} );

		it( 'should show entity type badge for internal entity links', () => {
			const badges = computeBadges( {
				url: '/my-page',
				type: 'page',
				isExternal: false,
			} );

			expect( badges ).toContainEqual( {
				label: 'Page',
				intent: 'none',
			} );
		} );

		it( 'should show "Internal link" badge for hash links', () => {
			const badges = computeBadges( {
				url: '#section',
				isExternal: false,
			} );

			expect( badges ).toContainEqual( {
				label: 'Internal link',
				intent: 'none',
			} );
		} );

		it( 'should show "Homepage" badge for root path', () => {
			const badges = computeBadges( {
				url: '/',
				isExternal: false,
			} );

			expect( badges ).toContainEqual( {
				label: 'Homepage',
				intent: 'none',
			} );
		} );

		test.each( [
			[ 'https://example.com' ],
			[ 'https://example.com/' ],
			[ 'http://example.com' ],
			[ 'http://example.com/' ],
		] )( 'should show "Homepage" badge when url is "%s"', ( url ) => {
			const badges = computeBadges( {
				url,
				homeUrl: 'https://example.com',
				isExternal: false,
			} );
			expect( badges ).toContainEqual( {
				label: 'Homepage',
				intent: 'none',
			} );
		} );

		test.each( [ [ 'https://sub.example.com/', 'https://example.com' ] ] )(
			'should not show Homepage badge when subdomain url "%s" does not match homeUrl "%s"',
			( url, homeUrl ) => {
				const badges = computeBadges( {
					url,
					homeUrl,
					isExternal: false,
				} );
				expect( badges ).not.toContainEqual( {
					label: 'Homepage',
					intent: 'none',
				} );
			}
		);

		test.each( [
			[ 'https://sub.example.com/', 'https://sub.example.com' ],
		] )(
			'should show Homepage badge when subdomain url "%s" matches homeUrl "%s"',
			( url, homeUrl ) => {
				const badges = computeBadges( {
					url,
					homeUrl,
					isExternal: false,
				} );
				expect( badges ).toContainEqual( {
					label: 'Homepage',
					intent: 'none',
				} );
			}
		);

		it( 'should show page badge for relative paths', () => {
			const badges = computeBadges( {
				url: '/relative-path',
				isExternal: false,
			} );

			expect( badges ).toContainEqual( {
				label: 'Page',
				intent: 'none',
			} );
		} );
	} );

	describe( 'draft links', () => {
		test.each( [
			[ 'page', '/?page_id=123', 'Page' ],
			[ 'page', 'https://example.com/?page_id=123', 'Page' ],
			[ 'post', 'https://example.com/?p=123', 'Post' ],
		] )(
			'should show entity type and Draft badges for draft %s "%s"',
			( type, url, label ) => {
				const badges = computeBadges( {
					url,
					homeUrl: 'https://example.com',
					type,
					entityStatus: 'draft',
					isExternal: false,
				} );

				expect( badges ).toEqual( [
					{ label, intent: 'none' },
					{ label: 'Draft', intent: 'low' },
				] );
			}
		);
	} );

	describe( 'status badges', () => {
		it( 'should show "No link selected" when URL is empty', () => {
			const badges = computeBadges( {
				url: '',
			} );

			expect( badges ).toContainEqual( {
				label: 'No link selected',
				intent: 'high',
			} );
		} );

		it( 'should show "Missing page" for broken entity bindings', () => {
			const badges = computeBadges( {
				url: '/some-page',
				type: 'page',
				hasBinding: true,
				isEntityAvailable: false,
			} );

			expect( badges ).toContainEqual( {
				label: 'Missing page',
				intent: 'high',
			} );
		} );

		it( 'should show "Published" badge for published entities', () => {
			const badges = computeBadges( {
				url: '/my-page',
				type: 'page',
				entityStatus: 'publish',
			} );

			expect( badges ).toContainEqual( {
				label: 'Published',
				intent: 'stable',
			} );
		} );

		it( 'should show "Draft" badge for draft entities', () => {
			const badges = computeBadges( {
				url: '/my-draft',
				type: 'post',
				entityStatus: 'draft',
			} );

			expect( badges ).toContainEqual( {
				label: 'Draft',
				intent: 'low',
			} );
		} );
	} );
} );

it( 'should show "Internal link" badge for hash links even when type is present', () => {
	const badges = computeBadges( {
		url: '#section',
		type: 'page', // Bug: type is set from previous link
		isExternal: false,
	} );

	// Should prioritize hash link detection over type
	expect( badges ).toContainEqual( {
		label: 'Internal link',
		intent: 'none',
	} );
	// Should NOT show Page badge
	expect( badges ).not.toContainEqual( {
		label: 'Page',
		intent: 'none',
	} );
} );

it( 'should show "Homepage" badge for root path even when type is present', () => {
	const badges = computeBadges( {
		url: '/',
		type: 'page',
		isExternal: false,
	} );

	// Should prioritize homepage detection over type
	expect( badges ).toContainEqual( {
		label: 'Homepage',
		intent: 'none',
	} );
	// Should NOT show Page badge
	expect( badges ).not.toContainEqual( {
		label: 'Page',
		intent: 'none',
	} );
} );

test.each( [
	[ 'www.test.com', 'URLs without protocol' ],
	[ 'google.com', 'domain-only URLs without protocol' ],
	[ 'https://google.com', 'external URLs' ],
	[ 'https://google.com/search', 'external URLs with paths' ],
] )(
	'should show "External link" badge for %s even when type is present (%s)',
	( url ) => {
		const badges = computeBadges( {
			url,
			type: 'page', // Bug: type is set incorrectly
			isExternal: true,
		} );

		// Should prioritize external link detection over type
		expect( badges ).toContainEqual( {
			label: 'External link',
			intent: 'none',
		} );
		// Should NOT show Page badge
		expect( badges ).not.toContainEqual( {
			label: 'Page',
			intent: 'none',
		} );
	}
);

it( 'should show "Page" badge for internal custom links', () => {
	const badges = computeBadges( {
		url: 'http://localhost:8888/test',
		type: 'custom',
		isExternal: false,
	} );

	// Should show Page badge for internal custom links
	expect( badges ).toContainEqual( {
		label: 'Page',
		intent: 'none',
	} );
	// Should NOT show Custom badge
	expect( badges ).not.toContainEqual( {
		label: 'Custom',
		intent: 'none',
	} );
} );

describe( 'homepage detection for entity links', () => {
	const homeUrl = 'https://example.com';

	test.each( [
		[ 'page', 'Page', `${ homeUrl }/?page_id=123` ],
		[ 'post', 'Post', `${ homeUrl }/?p=123` ],
	] )(
		'should show the %s type and status, not "Homepage", for a draft linked by its plain permalink',
		( type, typeLabel, url ) => {
			const badges = computeBadges( {
				url,
				homeUrl,
				type,
				isExternal: false,
				entityStatus: 'draft',
				hasBinding: true,
				isEntityAvailable: true,
				isEntityHomepage: false,
			} );

			expect( badges ).toEqual( [
				{ label: typeLabel, intent: 'none' },
				{ label: 'Draft', intent: 'low' },
			] );
		}
	);

	it( 'should show "Homepage" for the front page even when its URL is not the site root', () => {
		const badges = computeBadges( {
			url: `${ homeUrl }/sample-page/`,
			homeUrl,
			type: 'page',
			isExternal: false,
			entityStatus: 'publish',
			hasBinding: true,
			isEntityAvailable: true,
			isEntityHomepage: true,
		} );

		expect( badges ).toEqual( [
			{ label: 'Homepage', intent: 'none' },
			{ label: 'Published', intent: 'stable' },
		] );
	} );
} );

describe( 'useLinkPreview', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockUseRemoteUrlData.mockReturnValue( { richData: null } );
		( useSelect as Mock ).mockReturnValue( null );
	} );

	describe( 'title computation', () => {
		it( 'should use entityRecord.title.rendered when available', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: 'https://example.com',
					entityRecord: { title: { rendered: 'Test Page' } },
					type: 'page',
					hasBinding: false,
					isEntityAvailable: true,
				} )
			);

			expect( result.current.title ).toBe( 'Test Page' );
		} );

		it( 'should use entityRecord.title string when rendered not available', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: 'https://example.com',
					entityRecord: { title: 'Test Category' },
					type: 'category',
					hasBinding: false,
					isEntityAvailable: true,
				} )
			);

			expect( result.current.title ).toBe( 'Test Category' );
		} );

		it( 'should show "(no title)" for an untitled entity, not the title object', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: 'https://example.com/page',
					// Untitled page: an empty `title.rendered` object.
					entityRecord: { title: { raw: '', rendered: '' } },
					type: 'page',
					hasBinding: false,
					isEntityAvailable: true,
				} )
			);

			expect( result.current.title ).toBe( '(no title)' );
			// Truthy title, so no rich URL fetch.
			expect( mockUseRemoteUrlData ).toHaveBeenCalledWith( null );
		} );

		it( 'should use entityRecord.name for taxonomy terms', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: 'https://example.com',
					entityRecord: { name: 'Test Tag' },
					type: 'tag',
					hasBinding: false,
					isEntityAvailable: true,
				} )
			);

			expect( result.current.title ).toBe( 'Test Tag' );
		} );

		it( 'should use richData title when entity title not available', () => {
			mockUseRemoteUrlData.mockReturnValue( {
				richData: { title: 'External Site Title' },
			} );

			const { result } = renderHook( () =>
				useLinkPreview( {
					url: 'https://external.com',
					entityRecord: null,
					type: null,
					hasBinding: false,
					isEntityAvailable: false,
				} )
			);

			expect( result.current.title ).toBe( 'External Site Title' );
		} );

		it( 'should use URL when no title available', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: 'https://example.com/page',
					entityRecord: null,
					type: null,
					hasBinding: false,
					isEntityAvailable: false,
				} )
			);

			expect( result.current.title ).toBe( 'https://example.com/page' );
		} );

		it( 'should return "Add link" when no URL provided', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: '',
					entityRecord: null,
					type: null,
					hasBinding: false,
					isEntityAvailable: false,
				} )
			);

			expect( result.current.title ).toBe( 'Add link' );
		} );
	} );

	describe( 'URL computation', () => {
		it( 'should return a URL string', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: 'https://example.com/about',
					entityRecord: null,
					type: 'page',
					hasBinding: false,
					isEntityAvailable: true,
				} )
			);

			expect( typeof result.current.url ).toBe( 'string' );
			expect( result.current.url.length ).toBeGreaterThan( 0 );
		} );
	} );

	describe( 'image computation', () => {
		it( 'should fetch featured image when featured_media is available', () => {
			const mockMedia = {
				media_details: {
					sizes: {
						thumbnail: {
							source_url: 'https://example.com/thumb.jpg',
						},
					},
				},
			};

			( useSelect as Mock ).mockImplementation( ( callback ) =>
				callback( () => ( {
					getEntityRecord: () => mockMedia,
				} ) )
			);

			const { result } = renderHook( () =>
				useLinkPreview( {
					url: 'https://example.com',
					entityRecord: { featured_media: 123 },
					type: 'page',
					hasBinding: false,
					isEntityAvailable: true,
				} )
			);

			expect( result.current.image ).toBe(
				'https://example.com/thumb.jpg'
			);
		} );

		it( 'should return null when no featured_media', () => {
			( useSelect as Mock ).mockReturnValue( null );

			const { result } = renderHook( () =>
				useLinkPreview( {
					url: 'https://example.com',
					entityRecord: { title: 'Test' },
					type: 'page',
					hasBinding: false,
					isEntityAvailable: true,
				} )
			);

			expect( result.current.image ).toBeNull();
		} );
	} );

	describe( 'badges computation', () => {
		it( 'should show "No link selected" badge when no URL', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: '',
					entityRecord: null,
					type: null,
					hasBinding: false,
					isEntityAvailable: false,
				} )
			);

			expect( result.current.badges ).toContainEqual( {
				label: 'No link selected',
				intent: 'high',
			} );
		} );

		it( 'should show entity type badge when type is provided', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: 'https://example.com/page',
					entityRecord: { title: 'Test' },
					type: 'page',
					hasBinding: false,
					isEntityAvailable: true,
				} )
			);

			// Should have at least one badge
			expect( result.current.badges.length ).toBeGreaterThan( 0 );
		} );

		it( 'should show "Missing" badge when entity is not available', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: 'https://example.com',
					entityRecord: null,
					type: 'page',
					hasBinding: true,
					isEntityAvailable: false,
				} )
			);

			expect( result.current.badges ).toContainEqual( {
				label: 'Missing page',
				intent: 'high',
			} );
		} );

		it( 'should include badges when entity has status', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: 'https://example.com/post',
					entityRecord: { status: 'draft', title: 'Test' },
					type: 'post',
					hasBinding: false,
					isEntityAvailable: true,
				} )
			);

			// Just verify badges array exists and has items
			expect( Array.isArray( result.current.badges ) ).toBe( true );
			expect( result.current.badges.length ).toBeGreaterThan( 0 );
		} );
	} );

	describe( 'homepage badge for links bound to an entity', () => {
		const homeUrl = 'https://example.com';

		beforeEach( () => {
			( useSelect as Mock ).mockReturnValue( homeUrl );
		} );

		it( 'should show "Page" and "Draft", not "Homepage", for a draft page that is not the front page', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: `${ homeUrl }/?page_id=123`,
					entityRecord: { status: 'draft', title: 'Draft' },
					type: 'page',
					hasBinding: true,
					isEntityAvailable: true,
					isEntityHomepage: false,
				} )
			);

			expect( result.current.badges ).toEqual( [
				{ label: 'Page', intent: 'none' },
				{ label: 'Draft', intent: 'low' },
			] );
		} );

		it( 'should show "Homepage" for the front page', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: `${ homeUrl }/sample-page/`,
					entityRecord: { status: 'publish', title: 'Home' },
					type: 'page',
					hasBinding: true,
					isEntityAvailable: true,
					isEntityHomepage: true,
				} )
			);

			expect( result.current.badges ).toEqual( [
				{ label: 'Homepage', intent: 'none' },
				{ label: 'Published', intent: 'stable' },
			] );
		} );

		it( 'should use the URL when isEntityHomepage is not given', () => {
			const { result } = renderHook( () =>
				useLinkPreview( {
					url: '/',
					entityRecord: null,
					type: 'custom',
					hasBinding: false,
					isEntityAvailable: false,
				} )
			);

			expect( result.current.badges ).toEqual( [
				{ label: 'Homepage', intent: 'none' },
			] );
		} );
	} );
} );
