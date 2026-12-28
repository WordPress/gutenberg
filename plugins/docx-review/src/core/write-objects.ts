/** Pictures and footnotes added to a document. */
import { decodeEntities } from './html.ts';
import type { InlineObject } from './html.ts';
import type { MediaItem } from './types.ts';
import {
	attr,
	childElements,
	descendants,
	escapeAttribute,
	lookupNamespace,
	parseXml,
} from './xml.ts';
import type { PackageWriter } from './write-package.ts';
import { appendTo, applySplices, rootOf, insertInto } from './write-package.ts';
import { NS } from './write-templates.ts';
import { noteKey, tokensOf, pictureOf } from './write-runs.ts';
import type { PictureChange, RunContext } from './write-runs.ts';
import { Properties } from './write-props.ts';
import { newLine, NONE, plain } from './write-tables.ts';

const EMU_PER_PIXEL = 9525;
/** Text width of a page with one-inch margins. */
const MAX_WIDTH = 600;

/**
 * Pixel size of a picture, read from its first bytes.
 * @param bytes
 */
function sizeOf( bytes: Uint8Array ): [ number, number ] | undefined {
	const view = new DataView( bytes.buffer, bytes.byteOffset, bytes.length );
	if ( bytes.length > 24 && view.getUint32( 0 ) === 0x89504e47 ) {
		return [ view.getUint32( 16 ), view.getUint32( 20 ) ];
	}
	if ( bytes.length > 10 && view.getUint32( 0 ) === 0x47494638 ) {
		return [ view.getUint16( 6, true ), view.getUint16( 8, true ) ];
	}
	if ( bytes.length > 4 && view.getUint16( 0 ) === 0xffd8 ) {
		for ( let at = 2; at + 9 < bytes.length; ) {
			const marker = view.getUint8( at + 1 );
			if (
				marker >= 0xc0 &&
				marker <= 0xcf &&
				! [ 0xc4, 0xc8, 0xcc ].includes( marker )
			) {
				return [ view.getUint16( at + 7 ), view.getUint16( at + 5 ) ];
			}
			at += 2 + view.getUint16( at + 2 );
		}
	}
	return undefined;
}

/**
 * The drawing with another description or size.
 * @param xml
 * @param root0
 * @param root0.alt
 * @param root0.width
 * @param root0.height
 */
export function editedPictureXml(
	xml: string,
	{ alt, width, height }: PictureChange
): string | undefined {
	const extent = /<\w+:extent\s[^>]*>/.exec( xml )?.[ 0 ];
	const read = ( name: string ) =>
		Number( new RegExp( `\\s${ name }="(\\d+)"` ).exec( extent! )?.[ 1 ] );
	if ( ! extent || ! read( 'cx' ) || ! read( 'cy' ) ) {
		return undefined;
	}
	let result = xml;
	if ( alt !== undefined ) {
		result = result.replace(
			/<\w+:(?:docPr|cNvPr)\b(?:"[^"]*"|'[^']*'|[^"'>])*>/g,
			( tag ) =>
				tag
					.replace( /\sdescr=(?:"[^"]*"|'[^']*')/, '' )
					.replace(
						/\s*(\/?>)$/,
						( end ) =>
							` descr="${ escapeAttribute( alt ) }"${ end.trim() }`
					)
		);
	}
	if ( width || height ) {
		const [ oldWidth, oldHeight ] = [ read( 'cx' ), read( 'cy' ) ];
		const cx = width
			? width * EMU_PER_PIXEL
			: Math.round( ( height! * EMU_PER_PIXEL * oldWidth ) / oldHeight );
		const cy = height
			? height * EMU_PER_PIXEL
			: Math.round( ( cx * oldHeight ) / oldWidth );
		result = result.replace( /<\w+:ext(?:ent)?\s[^>]*\/?>/g, ( tag ) =>
			tag
				.replace( /\scx="\d+"/, ` cx="${ cx }"` )
				.replace( /\scy="\d+"/, ` cy="${ cy }"` )
		);
	}
	return result;
}

/**
 * Name of a picture as an upload changes it, without what WordPress adds.
 * @param path
 */
function stemsOf( path: string ): string[] {
	let name = path.replace( /[?#].*$/, '' ).replace( /^.*\//, '' );
	try {
		name = decodeURIComponent( name );
	} catch {
		// As it is.
	}
	const stem = name.toLowerCase().replace( /\.\w+$/, '' );
	const plainStem = stem.replace( /(?:-scaled|-rotated|-\d+x\d+)+$/, '' );
	return [ stem, plainStem, plainStem.replace( /-\d+$/, '' ) ].map(
		( item ) => item.replace( /[^\p{L}\p{N}]+/gu, '' )
	);
}

const isSameBytes = ( a: Uint8Array, b: Uint8Array ) =>
	a.length === b.length && a.every( ( byte, i ) => byte === b[ i ] );

/**
 * Finds the pictures of the file behind the addresses they have in a post. The
 * files decide when they are at hand; else the name of the upload, which has
 * the name of the picture in the file.
 *
 * @param content  Content, or the text of a footnote.
 * @param pictures Pictures of the file as imported, in order.
 * @param original Media of the file.
 * @param uploads  Media of the post, by address.
 * @return The content, with the addresses import gives to these pictures.
 */
export function withOwnPictures(
	content: string,
	pictures: InlineObject[],
	original: Record< string, MediaItem >,
	uploads: Record< string, MediaItem >
): string {
	const parts = Object.keys( original );
	const found = new Map< string, string | undefined >();
	const find = ( src: string ) => {
		const upload = uploads[ src ];
		const same =
			upload &&
			parts.find( ( part ) =>
				isSameBytes( original[ part ].bytes, upload.bytes )
			);
		if ( same ) {
			return same;
		}
		const isResized = /-(?:scaled|rotated|\d+x\d+)\.\w+$/.test( src );
		if ( upload && ! isResized ) {
			return undefined;
		}
		const stems = stemsOf( src );
		return parts.find( ( part ) => stems.includes( stemsOf( part )[ 0 ] ) );
	};
	const images = [
		...content.matchAll( /<img\b(?:"[^"]*"|'[^']*'|[^"'>])*>/g ),
	].map( ( { 0: tag, index } ) => ( {
		tag,
		index,
		src: decodeEntities( /\ssrc="([^"]*)"/.exec( tag )?.[ 1 ] ?? '' ),
		alt: decodeEntities( /\salt="([^"]*)"/.exec( tag )?.[ 1 ] ?? '' ),
	} ) );
	const known = pictures.map( ( item ) => {
		const { src, alt } = pictureOf( item );
		return { part: src.replace( /^docx-media:/, '' ), alt };
	} );
	const taken = new Set< number >();
	// The one in the same place comes first, for pictures that look the same.
	const take = (
		place: number,
		isMatch: ( picture: { part: string; alt: string } ) => boolean
	) => {
		const isFree = ( at: number ) =>
			at in known && ! taken.has( at ) && isMatch( known[ at ] );
		const at = isFree( place )
			? place
			: known.findIndex( ( _picture, i ) => isFree( i ) );
		if ( at < 0 ) {
			return undefined;
		}
		taken.add( at );
		return known[ at ].part;
	};
	const partOf = images.map( ( { src, alt }, place ) => {
		if ( ! src ) {
			return undefined;
		}
		if ( ! found.has( src ) ) {
			found.set(
				src,
				src.startsWith( 'docx-media:' )
					? src.replace( 'docx-media:', '' )
					: find( src )
			);
		}
		const part = found.get( src );
		const isSame = ( picture: { part: string } ) => picture.part === part;
		if (
			part !== undefined &&
			! take(
				place,
				( picture ) => isSame( picture ) && picture.alt === alt
			)
		) {
			take( place, isSame );
		}
		return part;
	} );
	let result = '';
	let end = 0;
	images.forEach( ( { tag, index, src, alt }, place ) => {
		// An upload that failed leaves the picture without an address.
		const part = src
			? partOf[ place ]
			: take( place, ( picture ) => picture.alt === alt );
		result += content.slice( end, index );
		result += part
			? tag.replace(
					/\ssrc="[^"]*"/,
					() => ` src="docx-media:${ escapeAttribute( part ) }"`
				)
			: tag;
		end = index + tag.length;
	} );
	return result + content.slice( end );
}

export function pictureXml(
	writer: PackageWriter,
	part: string,
	object: InlineObject,
	media: Record< string, MediaItem >
): string {
	const { src, alt, ...measures } = pictureOf( object );
	const name = src.replace( /^docx-media:/, '' );
	const item = media[ name ] ?? media[ src ];
	let relation: string;
	if ( item ) {
		relation = `r:embed="${ writer.image(
			name === src ? item.part : name,
			item.bytes,
			item.contentType,
			part
		) }"`;
	} else if ( writer.pkg.has( name ) ) {
		relation = `r:embed="${ writer.image(
			name,
			new Uint8Array(),
			'',
			part
		) }"`;
	} else if ( /^https?:/i.test( src ) ) {
		relation = `r:link="${ writer.externalImage( src, part ) }"`;
	} else {
		return '';
	}
	const own = item ? sizeOf( item.bytes ) : undefined;
	let { width = 0, height = 0 } = measures;
	const ratio = own && own[ 0 ] ? own[ 1 ] / own[ 0 ] : 0.75;
	if ( ! width ) {
		width = height
			? height / ratio
			: Math.min( own?.[ 0 ] || 480, MAX_WIDTH );
	}
	height ||= width * ratio;
	const size = [ width, height ].map( ( value ) =>
		Math.max( 1, Math.round( value * EMU_PER_PIXEL ) )
	);
	const id = writer.freshId();
	const label = `id="${ id }" name="Picture ${ id }" descr="${ escapeAttribute(
		alt
	) }"`;
	return `<${ writer.prefix }drawing><wp:inline xmlns:wp="${ NS.wp }" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${ size[ 0 ] }" cy="${ size[ 1 ] }"/><wp:docPr ${ label }/><a:graphic xmlns:a="${ NS.a }"><a:graphicData uri="${ NS.pic }"><pic:pic xmlns:pic="${ NS.pic }"><pic:nvPicPr><pic:cNvPr ${ label }/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip xmlns:r="${ NS.r }" ${ relation }/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${ size[ 0 ] }" cy="${ size[ 1 ] }"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></${ writer.prefix }drawing>`;
}

/**
 * Attribute with a relationship id, declaring its prefix when needed.
 * @param part
 * @param id
 */
export function relationAttribute( part: string, id: string ): string {
	const root = rootOf( part );
	return lookupNamespace( root, 'r' ) === NS.r
		? `r:id="${ id }"`
		: `xmlns:r="${ NS.r }" r:id="${ id }"`;
}

type NoteType = 'footnote' | 'endnote';

/** Footnotes and endnotes: bodies in their own parts, anchors in the text. */
export class FootnoteWriter {
	private writer: PackageWriter;
	private contents: Map< string, string >;
	private contextOf: ( part: string ) => RunContext;
	/** Ids given to new footnotes, by the id in the post. */
	private added = new Map< string, string >();

	constructor(
		writer: PackageWriter,
		footnotes: Array< { id: string; content: string } >,
		contextOf: ( part: string ) => RunContext
	) {
		this.writer = writer;
		this.contents = new Map(
			footnotes.map( ( { id, content } ) => [ id, content ] )
		);
		this.contextOf = contextOf;
	}

	/**
	 * Content of the anchor's run, and its properties.
	 * @param id
	 */
	anchor( id: string ): { content: string; properties: string } {
		const { writer } = this;
		const p = writer.prefix;
		const known = /^docx-fn-([ef])(.+)$/.exec( noteKey( id ) );
		let type: NoteType = known?.[ 1 ] === 'e' ? 'endnote' : 'footnote';
		let number = known?.[ 2 ];
		if ( ! number || ! this.has( type, number ) ) {
			type = 'footnote';
			number = this.added.get( id ) ?? this.create( id );
		}
		const style = writer.style( 'FootnoteReference' );
		return {
			content: `<${ p }${ type }Reference ${ p }id="${ number }"/>`,
			properties: `<${ p }rPr><${ p }rStyle ${ p }val="${ escapeAttribute(
				style
			) }"/></${ p }rPr>`,
		};
	}

	private notes( type: NoteType ) {
		const part = this.writer.find( `${ type }s` );
		if ( ! part ) {
			return [];
		}
		return childElements(
			rootOf( this.writer.text( part ) ),
			`w:${ type }`
		);
	}

	private has( type: NoteType, id: string ): boolean {
		return this.notes( type ).some(
			( note ) => attr( note, 'w:id' ) === id
		);
	}

	private freshId( type: NoteType ): string {
		return String(
			Math.max(
				0,
				...this.notes( type ).map(
					( note ) => Number( attr( note, 'w:id' ) ) || 0
				)
			) + 1
		);
	}

	private create( id: string ): string {
		const { writer } = this;
		const part = writer.ensure( 'footnotes' );
		const number = this.freshId( 'footnote' );
		this.added.set( id, number );
		const { root } = parseXml( writer.text( part ) );
		const p = root.name.slice( 0, root.name.indexOf( ':' ) + 1 );
		const context = { ...this.contextOf( part ), prefix: p };
		const body = newLine(
			plain( tokensOf( this.contents.get( id ) ?? '' ) ),
			NONE,
			context,
			new Properties( 'pPr', p ).setValue( 'pStyle', {
				val: writer.style( 'FootnoteText' ),
			} ),
			`<${ p }r><${ p }rPr><${ p }rStyle ${ p }val="${ escapeAttribute(
				writer.style( 'FootnoteReference' )
			) }"/></${ p }rPr><${ p }footnoteRef/></${ p }r><${ p }r><${ p }t xml:space="preserve"> </${ p }t></${ p }r>`
		);
		writer.setText(
			part,
			appendTo(
				writer.text( part ),
				`<${ p }footnote ${ p }id="${ number }">${ body }</${ p }footnote>`
			)
		);
		return number;
	}

	/**
	 * Gives each anchor its own footnote, and drops the ones that lost their
	 * anchor.
	 *
	 * @param document The new document.
	 * @param original The document it was made from.
	 * @return The document, with new ids where a footnote was copied.
	 */
	finish( document: string, original: string ): string {
		const splices: Array< { start: number; end: number; text: string } > =
			[];
		for ( const type of [ 'footnote', 'endnote' ] as const ) {
			const count = ( xml: string ) => {
				const ids = new Map< string, number >();
				for ( const item of descendants(
					rootOf( xml ),
					`w:${ type }Reference`
				) ) {
					const id = attr( item, 'w:id' ) ?? '';
					ids.set( id, ( ids.get( id ) ?? 0 ) + 1 );
				}
				return ids;
			};
			const before = count( original );
			const now = count( document );
			const part = this.writer.find( `${ type }s` );
			if ( ! part ) {
				continue;
			}
			const seen = new Map< string, number >();
			for ( const item of descendants(
				rootOf( document ),
				`w:${ type }Reference`
			) ) {
				const id = attr( item, 'w:id' ) ?? '';
				const uses = ( seen.get( id ) ?? 0 ) + 1;
				seen.set( id, uses );
				if ( uses <= Math.max( 1, before.get( id ) ?? 0 ) ) {
					continue;
				}
				const note = this.notes( type ).find(
					( candidate ) => attr( candidate, 'w:id' ) === id
				);
				if ( ! note ) {
					continue;
				}
				const fresh = this.freshId( type );
				const rename = ( xml: string ) =>
					xml.replace(
						/(\s[\w.-]*:?id=)(["'])[^"']*\2/,
						( _whole, name ) => `${ name }"${ fresh }"`
					);
				const copy = rename(
					note.src.slice( note.start, note.end )
				).replace( /\s[\w.-]+:paraId=(["'])[^"']*\1/g, '' );
				this.writer.setText(
					part,
					insertInto( note.src, note.parent!, Infinity, copy )
				);
				splices.push( {
					start: item.start,
					end: item.end,
					text: rename( item.src.slice( item.start, item.end ) ),
				} );
			}
			const gone = this.notes( type ).filter( ( note ) => {
				const id = attr( note, 'w:id' ) ?? '';
				return before.has( id ) && ! now.has( id );
			} );
			if ( gone.length ) {
				this.writer.setText(
					part,
					applySplices(
						this.writer.text( part ),
						gone.map( ( { start, end } ) => ( {
							start,
							end,
							text: '',
						} ) )
					)
				);
			}
		}
		return applySplices( document, splices );
	}
}
