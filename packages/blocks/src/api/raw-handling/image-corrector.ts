import { v4 as uuid } from 'uuid';
import { createBlobURL } from '@wordpress/blob';

export default function imageCorrector( img: Node ): void {
	if ( img.nodeName !== 'IMG' ) {
		return;
	}

	const node = img as HTMLImageElement;

	if ( node.src.indexOf( 'file:' ) === 0 ) {
		node.src = '';
	}

	// This piece cannot be tested outside a browser env.
	if ( node.src.indexOf( 'data:' ) === 0 ) {
		const [ , type, parameters, data ] =
			node.src.match( /^data:([^;,]*)([^,]*),(.*)$/s ) ?? [];

		if ( ! data || ! type ) {
			node.src = '';
			return;
		}

		let contents;

		// Both can throw on malformed data.
		try {
			contents = /;base64$/i.test( parameters )
				? Uint8Array.from( atob( data ), ( character ) =>
						character.charCodeAt( 0 )
					)
				: decodeURIComponent( data );
		} catch {
			node.src = '';
			return;
		}

		// Each pasted image needs its own filename: images pasted together are
		// uploaded concurrently, and identical names race in the server's
		// unique filename check, so one upload can overwrite another.
		const subtype = type.slice( type.indexOf( '/' ) + 1 );
		const name = `image-${ uuid().slice( 0, 8 ) }.${ subtype }`;
		const file = new window.File( [ contents ], name, { type } );

		node.src = createBlobURL( file );
	}

	// Remove trackers and hardly visible images.
	if ( node.height === 1 || node.width === 1 ) {
		node.parentNode!.removeChild( node );
	}
}
