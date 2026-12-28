import type { MediaItem, NoteSpec } from '../core/types.ts';

const PICTURE_ADDRESS = /^https?:\/\/\S+\.(?:png|jpe?g|gif|webp|avif|bmp)$/i;

// Calls back for each text in some JSON.
function eachText( value: unknown, callback: ( text: string ) => void ) {
	if ( typeof value === 'string' ) {
		callback( value );
	} else if ( value && typeof value === 'object' ) {
		Object.values( value ).forEach( ( item ) =>
			eachText( item, callback )
		);
	}
}

/**
 * The addresses of the pictures in a post, as written in it, also the ones a
 * suggestion would bring in.
 *
 * @param content   Content.
 * @param footnotes Footnotes.
 * @param notes     Notes.
 */
export function pictureAddresses(
	content: string,
	footnotes: Array< { content: string } >,
	notes: NoteSpec[]
): string[] {
	const found = new Set< string >();
	const parser = new window.DOMParser();
	const addImages = ( html: string ) => {
		if ( ! /<img\b/i.test( html ) ) {
			return;
		}
		// Such a document never loads its images or runs scripts.
		for ( const image of parser.parseFromString( html, 'text/html' )
			.images ) {
			found.add( image.getAttribute( 'src' ) ?? '' );
		}
	};
	addImages( content );
	footnotes.forEach( ( note ) => addImages( note.content ) );
	notes.forEach( ( note ) =>
		eachText( note.payload, ( text ) => {
			addImages( text );
			if ( PICTURE_ADDRESS.test( text ) ) {
				found.add( text );
			}
		} )
	);
	return [ ...found ].filter( ( url ) => /^https?:/i.test( url ) );
}

/**
 * Fetches pictures, a few at a time. The ones that are not in the media
 * library are left out, so the Word file links to them.
 *
 * @param urls     Addresses.
 * @param fetchOne Fetches one.
 */
export async function fetchPictures(
	urls: string[],
	fetchOne: ( url: string ) => Promise< MediaItem | undefined >
): Promise< Record< string, MediaItem > > {
	const media: Record< string, MediaItem > = {};
	const queue = [ ...urls ];
	await Promise.all(
		Array.from( { length: 4 }, async () => {
			for ( let url = queue.shift(); url; url = queue.shift() ) {
				const item = await fetchOne( url );
				if ( item ) {
					media[ url ] = item;
				}
			}
		} )
	);
	return media;
}
