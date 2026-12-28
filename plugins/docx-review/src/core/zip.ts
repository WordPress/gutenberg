/**
 * Opens and writes the zip package of a Word file. Parts keep their order and
 * parts nobody touched keep exactly the same bytes.
 */
import { strFromU8, unzipSync, zipSync } from 'fflate';
import type { Zippable } from 'fflate';
import { attr, childElements, decodeXml, parseXml } from './xml.ts';

const MEGABYTE = 1024 * 1024;

export type DocxErrorCode =
	'not-a-docx' | 'old-doc-or-encrypted' | 'too-large' | 'damaged';

/** A file that cannot be read at all, with a sentence for the user. */
export class DocxError extends Error {
	code: DocxErrorCode;
	constructor( code: DocxErrorCode, message: string ) {
		super( message );
		this.name = 'DocxError';
		this.code = code;
	}
}

export interface PackageLimits {
	maxParts?: number;
	/** Uncompressed bytes, all parts together. */
	maxBytes?: number;
	/** Highest compression ratio accepted for a part above 10 MB. */
	maxRatio?: number;
}

export interface Relationship {
	id: string;
	/** The last segment of the type URI, e.g. `comments`. */
	kind: string;
	type: string;
	/** Part name for an internal target, the URL for an external one. */
	target: string;
	external: boolean;
}

/**
 * Lookups ignore letter case and a leading slash, as the format asks.
 * @param name
 */
function normalizeName( name: string ): string {
	return name.replace( /\\/g, '/' ).replace( /^\/+/, '' ).toLowerCase();
}

export class OpcPackage {
	/** Part name as in the zip → bytes, in the order of the zip. */
	parts: Map< string, Uint8Array >;
	/** Parts whose bytes are not the ones that were packed. */
	damaged: string[] = [];
	private index = new Map< string, string >();
	private types?: {
		defaults: Map< string, string >;
		overrides: Map< string, string >;
	};

	constructor( parts: Map< string, Uint8Array > = new Map() ) {
		this.parts = parts;
		for ( const name of parts.keys() ) {
			this.index.set( normalizeName( name ), name );
		}
	}

	/**
	 * The name as stored, for a name in any letter case.
	 * @param name
	 */
	resolve( name: string ): string | undefined {
		return this.index.get( normalizeName( name ) );
	}

	has( name: string ): boolean {
		return this.resolve( name ) !== undefined;
	}

	get( name: string ): Uint8Array | undefined {
		const stored = this.resolve( name );
		return stored === undefined ? undefined : this.parts.get( stored );
	}

	/**
	 * Replaces a part in place, or adds it at the end.
	 * @param name
	 * @param bytes
	 */
	set( name: string, bytes: Uint8Array ): void {
		const stored = this.resolve( name ) ?? name;
		this.parts.set( stored, bytes );
		this.index.set( normalizeName( name ), stored );
		if ( normalizeName( name ) === '[content_types].xml' ) {
			this.types = undefined;
		}
	}

	delete( name: string ): void {
		const stored = this.resolve( name );
		if ( stored !== undefined ) {
			this.parts.delete( stored );
			this.index.delete( normalizeName( name ) );
		}
	}

	names(): string[] {
		return [ ...this.parts.keys() ];
	}

	text( name: string ): string | undefined {
		const bytes = this.get( name );
		return bytes && decodeXml( bytes ).text;
	}

	contentType( name: string ): string {
		if ( ! this.types ) {
			this.types = { defaults: new Map(), overrides: new Map() };
			try {
				const source = this.text( '[Content_Types].xml' );
				for ( const item of source
					? childElements( parseXml( source ).root )
					: [] ) {
					const type = attr( item, 'ContentType' ) ?? '';
					if ( item.tag === 'ct:Default' ) {
						this.types.defaults.set(
							( attr( item, 'Extension' ) ?? '' ).toLowerCase(),
							type
						);
					} else if ( item.tag === 'ct:Override' ) {
						this.types.overrides.set(
							normalizeName( attr( item, 'PartName' ) ?? '' ),
							type
						);
					}
				}
			} catch {
				// A damaged list of types: extensions still tell enough.
			}
		}
		const key = normalizeName( name );
		return (
			this.types.overrides.get( key ) ??
			this.types.defaults.get(
				key.slice( key.lastIndexOf( '.' ) + 1 )
			) ??
			''
		);
	}

	/**
	 * Relationships of a part ('' for the package), by id.
	 * @param part
	 */
	relationships( part: string ): Map< string, Relationship > {
		const result = new Map< string, Relationship >();
		const slash = part.lastIndexOf( '/' );
		const folder = part.slice( 0, slash + 1 );
		const source = this.text(
			`${ folder }_rels/${ part.slice( slash + 1 ) }.rels`
		);
		if ( ! source ) {
			return result;
		}
		for ( const item of childElements( parseXml( source ).root ) ) {
			const id = attr( item, 'Id' );
			const target = attr( item, 'Target' );
			if ( id === undefined || target === undefined ) {
				continue;
			}
			const type = attr( item, 'Type' ) ?? '';
			const external =
				( attr( item, 'TargetMode' ) ?? '' ).toLowerCase() ===
				'external';
			result.set( id, {
				id,
				type,
				kind: type.slice( type.lastIndexOf( '/' ) + 1 ),
				external,
				target: external ? target : resolveTarget( folder, target ),
			} );
		}
		return result;
	}
}

function resolveTarget( folder: string, target: string ): string {
	const clean = target.replace( /\\/g, '/' ).replace( /[#?].*$/, '' );
	const segments = clean.startsWith( '/' )
		? []
		: folder.split( '/' ).filter( Boolean );
	for ( const segment of clean.split( '/' ) ) {
		if ( segment === '..' ) {
			segments.pop();
		} else if ( segment && segment !== '.' ) {
			segments.push( segment );
		}
	}
	const joined = segments.join( '/' );
	try {
		return decodeURIComponent( joined );
	} catch {
		return joined;
	}
}

export function openPackage(
	bytes: Uint8Array,
	limits: PackageLimits = {}
): OpcPackage {
	const maxParts = limits.maxParts ?? 20_000;
	const maxBytes = limits.maxBytes ?? 256 * MEGABYTE;
	const maxRatio = limits.maxRatio ?? 1000;
	if ( bytes[ 0 ] === 0xd0 && bytes[ 1 ] === 0xcf && bytes[ 2 ] === 0x11 ) {
		throw new DocxError(
			'old-doc-or-encrypted',
			'This file is password-protected or in the old .doc format. Save it as an unprotected .docx file and try again.'
		);
	}
	let count = 0;
	let total = 0;
	let files: Record< string, Uint8Array >;
	const names: string[] = [];
	try {
		files = unzipSync( bytes, {
			filter: ( file ) => {
				total += file.originalSize;
				if ( total > maxBytes ) {
					throw new DocxError(
						'too-large',
						`This file is too large. Unpacked, it can have up to ${ Math.floor(
							maxBytes / MEGABYTE
						) } MB. Make the pictures smaller or split the document, and try again.`
					);
				}
				if (
					++count > maxParts ||
					( file.originalSize > 10 * MEGABYTE &&
						file.originalSize > file.size * maxRatio )
				) {
					throw new DocxError(
						'too-large',
						'This file unpacks to more data than can be opened safely.'
					);
				}
				if ( file.name.endsWith( '/' ) ) {
					return false;
				}
				names.push( file.name );
				return true;
			},
		} );
	} catch ( error ) {
		if ( error instanceof DocxError ) {
			throw error;
		}
		throw names.length || isZip( bytes )
			? new DocxError(
					'damaged',
					'This file is damaged or incomplete and cannot be opened. Download or copy it again.'
				)
			: new DocxError( 'not-a-docx', 'This is not a Word file.' );
	}
	const result = new OpcPackage(
		new Map( names.map( ( name ) => [ name, files[ name ] ] ) )
	);
	const checksums = readChecksums( bytes );
	result.damaged = names.filter( ( name ) => {
		const expected = checksums.get( name );
		return expected !== undefined && expected !== crc32( files[ name ] );
	} );
	return result;
}

export function isZip( bytes: Uint8Array ): boolean {
	return bytes[ 0 ] === 0x50 && bytes[ 1 ] === 0x4b && bytes[ 2 ] === 3;
}

/* eslint-disable no-bitwise -- a checksum is made of bit operations. */

/**
 * The CRC-32 of each file from the directory at the end of the zip. The
 * unzipper does not check them.
 *
 * @param bytes
 */
function readChecksums( bytes: Uint8Array ): Map< string, number > {
	const result = new Map< string, number >();
	const view = new DataView( bytes.buffer, bytes.byteOffset, bytes.length );
	let end = bytes.length - 22;
	while ( end >= 0 && view.getUint32( end, true ) !== 0x06054b50 ) {
		end--;
	}
	if ( end < 0 ) {
		return result;
	}
	let at = view.getUint32( end + 16, true );
	while (
		at + 46 <= bytes.length &&
		view.getUint32( at, true ) === 0x02014b50
	) {
		const start = at + 46;
		const next = start + view.getUint16( at + 28, true );
		const name = bytes.subarray( start, next );
		result.set(
			// Bit 11 marks UTF-8; older names are read byte by byte.
			strFromU8( name, ! ( view.getUint16( at + 8, true ) & 2048 ) ),
			view.getUint32( at + 16, true )
		);
		at =
			next +
			view.getUint16( at + 30, true ) +
			view.getUint16( at + 32, true );
	}
	return result;
}

const CRC_TABLE = Uint32Array.from( { length: 256 }, ( _, value ) => {
	for ( let bit = 0; bit < 8; bit++ ) {
		value = value & 1 ? ( value >>> 1 ) ^ 0xedb88320 : value >>> 1;
	}
	return value;
} );

function crc32( bytes: Uint8Array ): number {
	let crc = 0xffffffff;
	for ( let i = 0; i < bytes.length; i++ ) {
		crc = CRC_TABLE[ ( crc ^ bytes[ i ] ) & 255 ] ^ ( crc >>> 8 );
	}
	return ( crc ^ 0xffffffff ) >>> 0;
}

/* eslint-enable no-bitwise */

export function writePackage( pkg: OpcPackage ): Uint8Array {
	const files: Zippable = {};
	for ( const [ name, bytes ] of pkg.parts ) {
		const packed = /\.(png|jpe?g|gif|webp|zip|mp4|mp3)$/i.test( name );
		files[ name ] = [
			bytes,
			// A fixed date: the same document always gives the same file.
			{ level: packed ? 0 : 6, mtime: '1980-01-01T12:00:00' },
		];
	}
	return zipSync( files );
}
