import apiFetch from '@wordpress/api-fetch';
import { __, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import type {
	Loss,
	MediaItem,
	NoteSpec,
	WordPressImport,
} from '../core/types.ts';

interface Settings {
	/** Largest Word file, in bytes. */
	maxFileSize: number;
	/** What sets that size. */
	fileLimitReason: 'plugin' | 'network' | 'server';
	/** Largest request the server reads, in bytes. 0 means no limit. */
	maxRequestSize: number;
	/** Largest payload of one suggestion, in bytes. */
	maxPayloadSize: number;
	/** Whether the server takes images from the Word file itself. */
	readsZip: boolean;
}

export interface Report {
	fileName: string;
	imported: string;
	stats: WordPressImport[ 'stats' ] & { images: number };
	losses: Loss[];
}

export interface ExportData {
	title: string;
	content: string;
	notes: NoteSpec[];
	footnotes: Array< { id: string; content: string } >;
	file: { name: string; data: string } | null;
}

export const settings: Settings = {
	maxFileSize: 50 * 1024 * 1024,
	fileLimitReason: 'plugin',
	maxRequestSize: 0,
	maxPayloadSize: 65536,
	readsZip: false,
	...( window as any ).docxReviewSettings,
};

/** An error whose message is meant for the user. */
export class UserError extends Error {}

const MEGABYTE = 1024 * 1024;

/**
 * Sizes for a message, such that the larger one never reads as equal.
 *
 * @param size  What the user has.
 * @param limit What is allowed.
 */
function inMegabytes( size: number, limit: number ): [ string, string ] {
	const format = ( value: number ) =>
		value.toLocaleString( undefined, { maximumFractionDigits: 1 } );
	return [
		format( Math.ceil( ( size / MEGABYTE ) * 10 ) / 10 ),
		format( Math.floor( ( limit / MEGABYTE ) * 10 ) / 10 ),
	];
}

function requestError( size: number ): UserError {
	const [ needed, allowed ] = inMegabytes( size, settings.maxRequestSize );
	return new UserError(
		sprintf(
			/* translators: 1: Size the import needs, in megabytes. 2: Size the server accepts, in megabytes. */
			__(
				'This file is too large for your server. The import has to send %1$s MB, and the server accepts %2$s MB at a time. Your web host or server administrator can raise this limit. It is the PHP setting post_max_size.'
			),
			needed,
			allowed
		)
	);
}

/**
 * Checks a file against the limits of the server before anything is read or
 * sent. The error says which limit it is, and who can raise it.
 *
 * @param  size Size of the Word file, in bytes.
 * @throws {UserError} When it is too large.
 */
export function checkSize( size: number ) {
	if ( size > settings.maxFileSize ) {
		const sizes = inMegabytes( size, settings.maxFileSize );
		if ( settings.fileLimitReason === 'server' ) {
			throw new UserError(
				sprintf(
					/* translators: 1: Size of the file, in megabytes. 2: Largest size, in megabytes. */
					__(
						'This file has %1$s MB. Your server accepts uploads up to %2$s MB. Your web host or server administrator can raise this limit. It is the PHP setting upload_max_filesize or post_max_size.'
					),
					...sizes
				)
			);
		}
		if ( settings.fileLimitReason === 'network' ) {
			throw new UserError(
				sprintf(
					/* translators: 1: Size of the file, in megabytes. 2: Largest size, in megabytes. */
					__(
						'This file has %1$s MB. Your network allows uploads up to %2$s MB. A network administrator can raise this limit in the network settings, under Max upload file size.'
					),
					...sizes
				)
			);
		}
		throw new UserError(
			sprintf(
				/* translators: 1: Size of the file, in megabytes. 2: Largest size, in megabytes. */
				__(
					'This file has %1$s MB. Docx Review imports files up to %2$s MB. A developer of your site can raise this limit with the docx_review_max_file_size filter.'
				),
				...sizes
			)
		);
	}
	// The file is sent as text, which takes four bytes for three.
	const least = Math.ceil( size / 3 ) * 4;
	if ( settings.maxRequestSize && least > settings.maxRequestSize ) {
		throw requestError( least );
	}
}

export async function toBase64( bytes: Uint8Array ): Promise< string > {
	const url = await new Promise< string >( ( resolve, reject ) => {
		const reader = new window.FileReader();
		reader.onload = () => resolve( reader.result as string );
		reader.onerror = () => reject( reader.error );
		reader.readAsDataURL( new window.Blob( [ bytes as BlobPart ] ) );
	} );
	return url.slice( url.indexOf( ',' ) + 1 );
}

export function fromBase64( data: string ): Uint8Array {
	const text = window.atob( data );
	const bytes = new Uint8Array( text.length );
	for ( let i = 0; i < text.length; i++ ) {
		bytes[ i ] = text.charCodeAt( i );
	}
	return bytes;
}

/**
 * Turns whatever a request was rejected with into a sentence for the user.
 *
 * @param error What was thrown. A REST error is a plain object, not an `Error`.
 * @param copy  The sentence when there is no message to show.
 */
export function messageOf( error: unknown, copy: string ): string {
	const isShown =
		error instanceof UserError ||
		( !! error && typeof error === 'object' && 'code' in error );
	const message = isShown
		? ( error as { message?: unknown } ).message
		: undefined;
	return typeof message === 'string' && message ? message : copy;
}

export async function sendImport( {
	file,
	bytes,
	result,
	post,
	postType,
}: {
	file: File;
	bytes: Uint8Array;
	result: WordPressImport;
	post: number;
	postType: string;
} ): Promise< { post: number; link: string; report: Report } > {
	const media = await Promise.all(
		Object.values( result.media ).map( async ( item ) => ( {
			part: item.part,
			contentType: item.contentType,
			...( settings.readsZip
				? {}
				: { data: await toBase64( item.bytes ) } ),
		} ) )
	);
	const body = JSON.stringify( {
		post,
		postType,
		title: result.title || file.name.replace( /\.docx$/i, '' ),
		content: result.content,
		notes: result.notes,
		footnotes: result.footnotes,
		media,
		losses: result.losses,
		stats: result.stats,
		file: { name: file.name, data: await toBase64( bytes ) },
	} );
	const size = new window.Blob( [ body ] ).size;
	if ( settings.maxRequestSize && size > settings.maxRequestSize ) {
		throw requestError( size );
	}
	try {
		const response = ( await apiFetch( {
			path: '/docx-review/v1/import',
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body,
			parse: false,
		} ) ) as Response;
		return await response.json();
	} catch ( error ) {
		if ( ! error || typeof ( error as any ).json !== 'function' ) {
			throw error;
		}
		const response = error as Response;
		const answer = await response.json().catch( () => null );
		if ( ! answer && response.status === 413 ) {
			// Not from WordPress: something in front of it has its own limit.
			throw new UserError(
				sprintf(
					/* translators: %s: Size, in megabytes. */
					__(
						'Your web server refused this file because it is too large. The import has to send %s MB. Your web host or server administrator can raise this limit. On nginx it is client_max_body_size.'
					),
					inMegabytes( size, 0 )[ 0 ]
				)
			);
		}
		throw answer ?? error;
	}
}

export function fetchReport(
	post: number
): Promise< { report: Report | null; hasSource: boolean } > {
	return apiFetch( { path: `/docx-review/v1/report/${ post }` } );
}

export function fetchExportData( post: number ): Promise< ExportData > {
	return apiFetch( { path: `/docx-review/v1/export-data/${ post }` } );
}

export function deleteOriginal( post: number ): Promise< unknown > {
	return apiFetch( {
		path: `/docx-review/v1/original/${ post }`,
		method: 'DELETE',
	} );
}

/**
 * Fetches a picture of this site's media library.
 *
 * @param post Post it is in.
 * @param url  Its address in the content.
 * @return Undefined when the media library does not have it.
 */
export async function fetchPicture(
	post: number,
	url: string
): Promise< MediaItem | undefined > {
	try {
		const picture: { data: string; contentType: string } = await apiFetch( {
			path: addQueryArgs( `/docx-review/v1/picture/${ post }`, { url } ),
		} );
		return {
			part: url,
			contentType: picture.contentType,
			bytes: fromBase64( picture.data ),
		};
	} catch ( error ) {
		if ( ( error as any )?.code === 'docx_review_no_picture' ) {
			return undefined;
		}
		throw error;
	}
}
