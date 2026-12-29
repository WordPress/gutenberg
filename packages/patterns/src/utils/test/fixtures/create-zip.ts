interface ZipFixtureFile {
	path: string;
	content?: string;
	/**
	 * Compress the content, as operating systems do. Exported patterns are
	 * stored instead.
	 */
	deflate?: boolean;
	/**
	 * General purpose flags. The lowest bit marks an encrypted file.
	 */
	flags?: number;
	/**
	 * Overrides the compression method in the headers.
	 */
	method?: number;
	/**
	 * Overrides the uncompressed size in the headers.
	 */
	size?: number;
}

const encode = ( text: string ) => new TextEncoder().encode( text );

async function deflateRaw( data: Uint8Array< ArrayBuffer > ) {
	const stream = new Response( data ).body!.pipeThrough(
		new CompressionStream( 'deflate-raw' )
	);
	return new Uint8Array( await new Response( stream ).arrayBuffer() );
}

/**
 * Creates a zip archive.
 *
 * @param files   The files in the archive.
 * @param comment The archive comment.
 */
export async function createZip(
	files: Array< ZipFixtureFile >,
	comment = ''
) {
	const parts: Array< Uint8Array > = [];
	const directory: Array< Uint8Array > = [];
	let offset = 0;

	for ( const file of files ) {
		const { path, content = '', deflate, flags = 0, method, size } = file;
		const name = encode( path );
		const raw = encode( content );
		const data = deflate ? await deflateRaw( raw ) : raw;
		const usedMethod = method ?? ( deflate ? 8 : 0 );
		// Only in the local header, so the two have different lengths.
		const localExtra = new Uint8Array( 4 );

		const local = new DataView( new ArrayBuffer( 30 ) );
		local.setUint32( 0, 0x04034b50, true );
		local.setUint16( 6, flags, true );
		local.setUint16( 8, usedMethod, true );
		local.setUint16( 26, name.length, true );
		local.setUint16( 28, localExtra.length, true );

		const central = new DataView( new ArrayBuffer( 46 ) );
		central.setUint32( 0, 0x02014b50, true );
		central.setUint16( 8, flags, true );
		central.setUint16( 10, usedMethod, true );
		central.setUint32( 20, data.length, true );
		central.setUint32( 24, size ?? raw.length, true );
		central.setUint16( 28, name.length, true );
		central.setUint32( 42, offset, true );

		parts.push( new Uint8Array( local.buffer ), name, localExtra, data );
		directory.push( new Uint8Array( central.buffer ), name );
		offset += 30 + name.length + localExtra.length + data.length;
	}

	const end = new DataView( new ArrayBuffer( 22 ) );
	end.setUint32( 0, 0x06054b50, true );
	end.setUint16( 8, files.length, true );
	end.setUint16( 10, files.length, true );
	end.setUint32(
		12,
		directory.reduce( ( size, part ) => size + part.length, 0 ),
		true
	);
	end.setUint32( 16, offset, true );
	end.setUint16( 20, encode( comment ).length, true );

	parts.push( ...directory, new Uint8Array( end.buffer ), encode( comment ) );
	const zip = new Uint8Array(
		parts.reduce( ( size, part ) => size + part.length, 0 )
	);
	let position = 0;
	for ( const part of parts ) {
		zip.set( part, position );
		position += part.length;
	}
	return zip;
}
