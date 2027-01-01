import { __ } from '@wordpress/i18n';

/*
 * A minimal zip reader for the archives that exporting several patterns
 * creates, and for the same files zipped again by an operating system. It reads
 * stored and deflated entries, and leaves the decompression to the browser.
 *
 * Every number in a zip file is little-endian. The offsets below come from
 * https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT.
 */
const END_OF_CENTRAL_DIRECTORY = {
	signature: 0x06054b50,
	size: 22,
	maxCommentSize: 0xffff,
};
const CENTRAL_DIRECTORY_HEADER = { signature: 0x02014b50, size: 46 };
const LOCAL_FILE_HEADER = { signature: 0x04034b50, size: 30 };

/**
 * The largest file to unpack, far above any pattern's size. It keeps a broken or
 * malicious archive from filling up the memory.
 */
const MAX_FILE_SIZE = 50 * 1024 * 1024;

const STORED = 0;
const DEFLATED = 8;

/**
 * A file in a zip archive.
 */
export interface ZipEntry {
	/**
	 * The path of the file in the archive.
	 */
	path: string;

	/**
	 * Reads and decompresses the file. Rejects if that isn't possible, which
	 * doesn't affect the other entries.
	 */
	getFile: () => Promise< File >;
}

const createInvalidZipError = () => new Error( __( 'Invalid zip file' ) );

async function readView( blob: Blob, start: number, end: number ) {
	if ( start < 0 || end > blob.size ) {
		throw createInvalidZipError();
	}
	return new DataView( await blob.slice( start, end ).arrayBuffer() );
}

/**
 * Reads a stream of a known size. Stops as soon as there is more data, because
 * an archive can claim to hold less than it unpacks to.
 *
 * @param stream The stream.
 * @param size   The size that the data has to have.
 */
async function readStream(
	stream: ReadableStream< Uint8Array< ArrayBuffer > >,
	size: number
) {
	const content = new Uint8Array( size );
	const reader = stream.getReader();
	let position = 0;
	while ( true ) {
		const { done, value } = await reader.read();
		if ( done ) {
			break;
		}
		if ( position + value.length > size ) {
			await reader.cancel();
			throw createInvalidZipError();
		}
		content.set( value, position );
		position += value.length;
	}
	if ( position !== size ) {
		throw createInvalidZipError();
	}
	return content;
}

/**
 * Finds the record at the end of the archive that locates the list of entries.
 *
 * @param archive The zip archive.
 */
async function readEndOfCentralDirectory( archive: Blob ) {
	const { signature, size, maxCommentSize } = END_OF_CENTRAL_DIRECTORY;
	// Only a comment can follow the record, so there is no need to read more.
	const view = await readView(
		archive,
		Math.max( 0, archive.size - size - maxCommentSize ),
		archive.size
	);

	for ( let i = view.byteLength - size; i >= 0; i-- ) {
		if (
			view.getUint32( i, true ) === signature &&
			// The comment has to end where the archive does. Otherwise this is
			// the signature showing up in other data.
			i + size + view.getUint16( i + 20, true ) === view.byteLength
		) {
			return {
				count: view.getUint16( i + 10, true ),
				directorySize: view.getUint32( i + 12, true ),
				directoryOffset: view.getUint32( i + 16, true ),
			};
		}
	}

	throw createInvalidZipError();
}

/**
 * Lists the files in a zip archive, without reading their content.
 *
 * Rejects when the archive isn't a zip file, or is a Zip64 one: those hold
 * more than 65,535 files or 4 GB, and their placeholder offsets are out of range.
 *
 * @param archive The zip archive.
 */
export async function readZipEntries(
	archive: Blob
): Promise< Array< ZipEntry > > {
	const { count, directorySize, directoryOffset } =
		await readEndOfCentralDirectory( archive );
	const directory = await readView(
		archive,
		directoryOffset,
		directoryOffset + directorySize
	);

	const entries: Array< ZipEntry > = [];
	let position = 0;
	for ( let i = 0; i < count; i++ ) {
		if (
			position + CENTRAL_DIRECTORY_HEADER.size > directory.byteLength ||
			directory.getUint32( position, true ) !==
				CENTRAL_DIRECTORY_HEADER.signature
		) {
			throw createInvalidZipError();
		}

		const flags = directory.getUint16( position + 8, true );
		const method = directory.getUint16( position + 10, true );
		const compressedSize = directory.getUint32( position + 20, true );
		const uncompressedSize = directory.getUint32( position + 24, true );
		const pathLength = directory.getUint16( position + 28, true );
		const extraLength = directory.getUint16( position + 30, true );
		const commentLength = directory.getUint16( position + 32, true );
		const headerOffset = directory.getUint32( position + 42, true );

		const pathStart = position + CENTRAL_DIRECTORY_HEADER.size;
		if ( pathStart + pathLength > directory.byteLength ) {
			throw createInvalidZipError();
		}
		const path = new TextDecoder().decode(
			new Uint8Array( directory.buffer, pathStart, pathLength )
		);
		position = pathStart + pathLength + extraLength + commentLength;

		// Folders have an entry of their own.
		if ( path.endsWith( '/' ) ) {
			continue;
		}

		entries.push( {
			path,
			async getFile() {
				// The lowest bit marks an encrypted file.
				if ( flags % 2 === 1 ) {
					throw new Error( __( 'The file is password protected' ) );
				}
				if ( method !== STORED && method !== DEFLATED ) {
					throw new Error( __( 'Unsupported zip compression' ) );
				}
				if ( uncompressedSize > MAX_FILE_SIZE ) {
					throw new Error( __( 'The file is too large' ) );
				}

				// The path and extra field can differ in length from the ones in
				// the central directory, so the local header has to be read too.
				const header = await readView(
					archive,
					headerOffset,
					headerOffset + LOCAL_FILE_HEADER.size
				);
				if (
					header.getUint32( 0, true ) !== LOCAL_FILE_HEADER.signature
				) {
					throw createInvalidZipError();
				}
				const start =
					headerOffset +
					LOCAL_FILE_HEADER.size +
					header.getUint16( 26, true ) +
					header.getUint16( 28, true );
				const data = archive.slice( start, start + compressedSize );

				let content: Uint8Array< ArrayBuffer >;
				try {
					const stream = data.stream();
					content = await readStream(
						method === DEFLATED
							? stream.pipeThrough(
									new DecompressionStream( 'deflate-raw' )
								)
							: stream,
						uncompressedSize
					);
				} catch {
					// The browser's message is a technical one, about the stream.
					throw createInvalidZipError();
				}

				return new File( [ content ], path.split( '/' ).pop()! );
			},
		} );
	}

	return entries;
}
