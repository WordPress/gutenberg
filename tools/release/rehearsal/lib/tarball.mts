/**
 * Reads npm package tarballs.
 */
import crypto from 'node:crypto';
import zlib from 'node:zlib';

/**
 * Lists the files in a gzipped tar archive.
 *
 * Supports ustar headers, pax `path` records and GNU long names, which
 * covers the archives npm and Lerna produce.
 *
 * @param {Buffer} archive Gzipped tar data.
 *
 * @return {Array<{path: string, type: string, mode: string, size: number, sha256: string, content: Buffer}>} Entries in archive order.
 */
export function readTarball( archive ) {
	const data = zlib.gunzipSync( archive );
	const entries = [];
	let offset = 0;
	let longName = null;
	let paxPath = null;
	while ( offset + 512 <= data.length ) {
		const header = data.subarray( offset, offset + 512 );
		if ( header.every( ( byte ) => byte === 0 ) ) {
			break;
		}
		const name = field( header, 0, 100 );
		const mode = field( header, 100, 8 );
		const size = parseInt( field( header, 124, 12 ) || '0', 8 );
		const typeflag = String.fromCharCode( header[ 156 ] || 48 );
		const prefix =
			field( header, 257, 6 ) === 'ustar'
				? field( header, 345, 155 )
				: '';
		const body = data.subarray( offset + 512, offset + 512 + size );
		offset += 512 + Math.ceil( size / 512 ) * 512;

		if ( typeflag === 'L' ) {
			longName = body.toString().replace( /\0+$/, '' );
			continue;
		}
		if ( typeflag === 'x' ) {
			paxPath = parsePax( body ).path ?? null;
			continue;
		}
		if ( typeflag === 'g' ) {
			continue;
		}
		const entryPath =
			paxPath ?? longName ?? ( prefix ? `${ prefix }/${ name }` : name );
		longName = null;
		paxPath = null;
		entries.push( {
			path: entryPath,
			type: typeflag === '5' ? 'directory' : typeflag,
			mode: ( parseInt( mode || '0', 8 ) % 0o10000 )
				.toString( 8 )
				.padStart( 4, '0' ),
			size,
			sha256: crypto
				.createHash( 'sha256' )
				.update( body )
				.digest( 'hex' ),
			content: Buffer.from( body ),
		} );
	}
	return entries;
}

/**
 * Summarizes a package tarball for comparison.
 *
 * Paths drop the leading `package/` directory. Archive timestamps and owner
 * fields are not part of the summary.
 *
 * @param {Buffer} archive Gzipped tar data.
 *
 * @return {{manifest: Object, files: Array<{path: string, mode: string, size: number, sha256: string}>}} Summary.
 */
export function summarizePackageTarball( archive ) {
	const entries = readTarball( archive ).filter(
		( entry ) => entry.type !== 'directory'
	);
	const files = entries
		.map( ( entry ) => ( {
			path: entry.path.replace( /^[^/]+\//, '' ),
			mode: entry.mode,
			size: entry.size,
			sha256: entry.sha256,
		} ) )
		.sort( ( a, b ) => a.path.localeCompare( b.path ) );
	const manifestEntry = entries.find(
		( entry ) => entry.path.replace( /^[^/]+\//, '' ) === 'package.json'
	);
	return {
		manifest: manifestEntry
			? JSON.parse( manifestEntry.content.toString() )
			: null,
		files,
	};
}

/**
 * Reads a NUL-terminated header field.
 *
 * @param {Buffer} header Header block.
 * @param {number} start  Offset.
 * @param {number} length Length.
 *
 * @return {string} Field value.
 */
function field( header, start, length ) {
	const raw = header.subarray( start, start + length );
	const end = raw.indexOf( 0 );
	return raw
		.subarray( 0, end === -1 ? length : end )
		.toString()
		.trim();
}

/**
 * Parses pax extended header records.
 *
 * @param {Buffer} body Record data.
 *
 * @return {Object<string, string>} Records.
 */
function parsePax( body ) {
	const records = {};
	let offset = 0;
	while ( offset < body.length ) {
		const space = body.indexOf( 0x20, offset );
		if ( space === -1 ) {
			break;
		}
		const length = parseInt(
			body.subarray( offset, space ).toString(),
			10
		);
		if ( ! length ) {
			break;
		}
		const record = body
			.subarray( space + 1, offset + length - 1 )
			.toString();
		const equals = record.indexOf( '=' );
		records[ record.slice( 0, equals ) ] = record.slice( equals + 1 );
		offset += length;
	}
	return records;
}
