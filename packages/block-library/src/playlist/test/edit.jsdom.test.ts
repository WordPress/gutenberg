import { describe, expect, it } from 'vitest';
import {
	getTrackAttributes,
	isSortedByTitle,
	sortTracksByTitle,
} from '../utils';

describe( 'Playlist block edit utilities', () => {
	describe( 'getTrackAttributes', () => {
		it( 'should transform media object to track attributes', () => {
			const media = {
				id: 123,
				url: 'https://example.com/song.mp3',
				title: 'My Song',
				artist: 'The Artist',
				album: 'Great Album',
				fileLength: '3:45',
				image: {
					src: 'https://example.com/cover.jpg',
					alt: 'A bright abstract track image',
				},
			};

			const result = getTrackAttributes( media );

			expect( result ).toEqual( {
				id: 123,
				src: 'https://example.com/song.mp3',
				title: 'My Song',
				artist: 'The Artist',
				album: 'Great Album',
				length: '3:45',
				image: 'https://example.com/cover.jpg',
				imageAlt: 'A bright abstract track image',
			} );
		} );

		it( 'should use URL as id when attachment id is not available', () => {
			const media = {
				url: 'https://example.com/song.mp3',
				title: 'My Song',
			};

			const result = getTrackAttributes( media );

			expect( result.id ).toBe( 'https://example.com/song.mp3' );
			expect( result.image ).toBeUndefined();
			expect( result.imageAlt ).toBeUndefined();
		} );

		it( 'should transform raw uploaded attachment data to track attributes', () => {
			const media = {
				id: 123,
				source_url: 'https://example.com/song.mp3',
				title: { raw: 'My &amp; Song' },
				media_details: {
					artist: 'Media Details Artist',
					album: 'Media Details Album',
					length_formatted: '4:30',
				},
				image: {
					source_url: 'https://example.com/cover.jpg',
					alt_text: 'A black and white portrait',
				},
			};

			const result = getTrackAttributes( media );

			expect( result ).toEqual( {
				id: 123,
				src: 'https://example.com/song.mp3',
				title: 'My & Song',
				artist: 'Media Details Artist',
				album: 'Media Details Album',
				length: '4:30',
				image: 'https://example.com/cover.jpg',
				imageAlt: 'A black and white portrait',
			} );
		} );

		it( 'should fall back to meta.artist when artist is not available', () => {
			const media = {
				url: 'https://example.com/song.mp3',
				title: 'My Song',
				meta: { artist: 'Meta Artist' },
			};

			const result = getTrackAttributes( media );

			expect( result.artist ).toBe( 'Meta Artist' );
		} );

		it( 'should fall back to media_details.artist when artist and meta.artist are not available', () => {
			const media = {
				url: 'https://example.com/song.mp3',
				title: 'My Song',
				media_details: { artist: 'Media Details Artist' },
			};

			const result = getTrackAttributes( media );

			expect( result.artist ).toBe( 'Media Details Artist' );
		} );

		it( 'should use "Unknown artist" when no artist is available', () => {
			const media = {
				url: 'https://example.com/song.mp3',
				title: 'My Song',
			};

			const result = getTrackAttributes( media );

			expect( result.artist ).toBe( 'Unknown artist' );
		} );

		it( 'should use "Unknown album" when no album is available', () => {
			const media = {
				url: 'https://example.com/song.mp3',
				title: 'My Song',
			};

			const result = getTrackAttributes( media );

			expect( result.album ).toBe( 'Unknown album' );
		} );

		it( 'should use media_details.length_formatted when fileLength is not available', () => {
			const media = {
				url: 'https://example.com/song.mp3',
				title: 'My Song',
				media_details: { length_formatted: '4:30' },
			};

			const result = getTrackAttributes( media );

			expect( result.length ).toBe( '4:30' );
		} );

		it( 'should exclude default audio icon from image', () => {
			const media = {
				url: 'https://example.com/song.mp3',
				title: 'My Song',
				image: {
					src: 'https://example.com/wp-includes/images/media/audio.svg',
				},
			};

			const result = getTrackAttributes( media );

			expect( result.image ).toBe( '' );
			expect( result.imageAlt ).toBe( '' );
		} );

		it( 'should include image URLs', () => {
			const media = {
				url: 'https://example.com/song.mp3',
				title: 'My Song',
				image: {
					src: 'https://example.com/cover.jpg',
					alt_text: 'A black and white portrait',
				},
			};

			const result = getTrackAttributes( media );

			expect( result.image ).toBe( 'https://example.com/cover.jpg' );
			expect( result.imageAlt ).toBe( 'A black and white portrait' );
		} );
	} );

	describe( 'sortTracksByTitle', () => {
		const tracks = [ 'Mango', 'Apple', 'Zebra' ].map( ( title ) => ( {
			attributes: { title },
		} ) );
		const titles = ( sorted: typeof tracks ) =>
			sorted.map( ( track ) => track.attributes.title );

		it( 'sorts tracks from A to Z', () => {
			expect( titles( sortTracksByTitle( tracks, 'asc' ) ) ).toEqual( [
				'Apple',
				'Mango',
				'Zebra',
			] );
		} );

		it( 'sorts tracks from Z to A', () => {
			expect( titles( sortTracksByTitle( tracks, 'desc' ) ) ).toEqual( [
				'Zebra',
				'Mango',
				'Apple',
			] );
		} );

		it( 'leaves the original tracks unchanged', () => {
			sortTracksByTitle( tracks, 'asc' );

			expect( titles( tracks ) ).toEqual( [ 'Mango', 'Apple', 'Zebra' ] );
		} );
	} );

	describe( 'isSortedByTitle', () => {
		const withTitles = ( ...titles: ( string | undefined )[] ) =>
			titles.map( ( title ) => ( { attributes: { title } } ) );

		it( 'matches tracks in that order', () => {
			expect( isSortedByTitle( withTitles( 'A', 'B' ), 'asc' ) ).toBe(
				true
			);
			expect( isSortedByTitle( withTitles( 'B', 'A' ), 'desc' ) ).toBe(
				true
			);
		} );

		it( 'does not match tracks in another order', () => {
			expect( isSortedByTitle( withTitles( 'B', 'A' ), 'asc' ) ).toBe(
				false
			);
			expect(
				isSortedByTitle( withTitles( 'A', 'C', 'B' ), 'desc' )
			).toBe( false );
		} );

		it( 'matches either order when the order cannot be told', () => {
			for ( const order of [ 'asc', 'desc' ] ) {
				expect( isSortedByTitle( [], order ) ).toBe( true );
				expect( isSortedByTitle( withTitles( 'A' ), order ) ).toBe(
					true
				);
				expect( isSortedByTitle( withTitles( 'A', 'A' ), order ) ).toBe(
					true
				);
			}
		} );

		it( 'treats a missing title as empty', () => {
			expect(
				isSortedByTitle( withTitles( undefined, 'A' ), 'asc' )
			).toBe( true );
		} );
	} );
} );
