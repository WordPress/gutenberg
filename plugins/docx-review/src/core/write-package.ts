/**
 * Adding to a package: parts, relationships, content types, styles, numbering
 * and pictures. Existing XML is spliced, never written anew.
 */
import {
	attr,
	child,
	childElements,
	encodeXml,
	escapeAttribute,
	lookupNamespace,
	parseXml,
} from './xml.ts';
import type { XmlElement } from './xml.ts';
import type { SourceIndex } from './read.ts';
import type { OpcPackage } from './zip.ts';
import {
	abstractNumbering,
	EMPTY_PARTS,
	EXTRA_STYLES,
	headingStyle,
	NS,
	PART_TYPES,
	REL_HYPERLINK,
	REL_IMAGE,
} from './write-templates.ts';
import type { PartKind } from './write-templates.ts';

/** The largest parts are looked through again and again in one export. */
const trees = new Map< string, XmlElement >();
const TREES = 6;

/**
 * The root element of a part, only read once.
 * @param source
 */
export function rootOf( source: string ): XmlElement {
	let root = trees.get( source );
	if ( root ) {
		trees.delete( source );
	} else {
		root = parseXml( source ).root;
	}
	trees.set( source, root );
	if ( trees.size > TREES ) {
		trees.delete( trees.keys().next().value! );
	}
	return root;
}

/** Gives back the memory, when an export is done. */
export const forgetRoots = () => trees.clear();

/** Replaces `[ start, end )` of a string. */
export interface Splice {
	start: number;
	end: number;
	text: string;
}

/**
 * Applies replacements to a string. Two at one place keep their order.
 *
 * @param source  The string.
 * @param splices What to replace; they must not overlap.
 * @return The new string.
 */
export function applySplices( source: string, splices: Splice[] ): string {
	const ordered = splices
		.map( ( splice, index ) => ( { ...splice, index } ) )
		.sort(
			( a, b ) => a.start - b.start || a.end - b.end || a.index - b.index
		);
	let out = '';
	let at = 0;
	for ( const { start, end, text } of ordered ) {
		if ( start < at ) {
			throw new Error( 'Overlapping changes to the document.' );
		}
		out += source.slice( at, start ) + text;
		at = end;
	}
	return out + source.slice( at );
}

/**
 * The XML with something added just inside the end of its root element.
 * @param source
 * @param xml
 */
export function appendTo( source: string, xml: string ): string {
	const root = rootOf( source );
	return insertInto( source, root, root.children.length, xml );
}

/**
 * The XML with something added before the child with this index.
 * @param source
 * @param parent
 * @param index
 * @param xml
 */
export function insertInto(
	source: string,
	parent: XmlElement,
	index: number,
	xml: string
): string {
	if ( parent.innerEnd === parent.end ) {
		// `<w:x/>` has to be opened.
		return applySplices( source, [
			{
				start: parent.start,
				end: parent.end,
				text: `${ source
					.slice( parent.start, parent.end )
					.replace( /\s*\/>$/, '>' ) }${ xml }</${ parent.name }>`,
			},
		] );
	}
	const at = parent.children[ index ]?.start ?? parent.innerEnd;
	return source.slice( 0, at ) + xml + source.slice( at );
}

/**
 * Declares a namespace on the root element, as one that may be ignored.
 * @param source
 * @param prefix
 * @param uri
 */
export function declareNamespace(
	source: string,
	prefix: string,
	uri: string
): string {
	const root = rootOf( source );
	if ( lookupNamespace( root, prefix ) === uri ) {
		return source;
	}
	const tag = source.slice( root.start, root.innerStart );
	let next = tag.replace(
		/\s*\/?>$/,
		( end ) => ` xmlns:${ prefix }="${ uri }"${ end }`
	);
	const ignorable = root.attributes.find(
		( { tag: name } ) => name === 'mc:Ignorable'
	);
	if ( ignorable ) {
		next = next.replace(
			/(\s[\w.-]+:Ignorable\s*=\s*["'])([^"']*)/,
			( _whole, name, value ) =>
				`${ name }${ `${ value } ${ prefix }`.trim() }`
		);
	} else {
		const mc = lookupNamespace( root, 'mc' );
		next = next.replace(
			/\s*\/?>$/,
			( end ) =>
				`${ mc ? '' : ` xmlns:mc="${ NS.mc }"` } mc:Ignorable="${ prefix }"${ end }`
		);
	}
	return (
		source.slice( 0, root.start ) + next + source.slice( root.innerStart )
	);
}

const IMAGE_TYPES: Record< string, string > = {
	'image/png': 'png',
	'image/jpeg': 'jpeg',
	'image/gif': 'gif',
	'image/webp': 'webp',
	'image/svg+xml': 'svg',
	'image/bmp': 'bmp',
	'image/tiff': 'tiff',
};

/** The start tag of a revision, up to the end of its id. */
const REVISION_ID =
	/(<[\w.-]+:(?:ins|del|moveFrom|moveTo|cellIns|cellDel|cellMerge|\w+Change)\s(?:[^>]*?\s)?[\w.-]+:id=["'])([^"']*)["']/g;

export class PackageWriter {
	readonly pkg: OpcPackage;
	readonly documentPart: string;
	/** Prefix of the WordprocessingML names in the main document. */
	readonly prefix: string;
	private partOf: Record< string, string >;
	private encodings = new Map< string, string >();
	private texts = new Map< string, string >();
	private nextId: number;
	private sources = new Map< string, string >();
	private hasChanges = false;
	private relations = new Map< string, string >();
	private lists = new Map< string, string >();

	constructor( index: SourceIndex ) {
		this.pkg = index.package;
		this.documentPart = index.documentPart;
		this.partOf = { ...index.partOf };
		const { name } = index.parts[ index.documentPart ].root;
		this.prefix = name.slice( 0, name.indexOf( ':' ) + 1 );
		let highest = 0;
		for ( const [ part, { source, encoding } ] of Object.entries(
			index.parts
		) ) {
			this.encodings.set( part, encoding );
			this.sources.set( part, source );
			for ( const [ , id ] of source.matchAll(
				/<[\w.-]+:(?:ins|del|move\w+|bookmark\w+|cell\w+|\w+Change|customXml\w+)\s[^>]*?[\w.-]+:id="(\d+)"/g
			) ) {
				highest = Math.max( highest, Number( id ) );
			}
		}
		// Ids are 32-bit; start over from an unlikely place when they run out.
		this.nextId = highest < 2147000000 ? highest + 1 : 1147000000;
	}

	/** An id for a revision that the file does not use yet. */
	freshId(): string {
		return String( this.nextId++ );
	}

	text( part: string ): string {
		return this.texts.get( part ) ?? this.pkg.text( part ) ?? '';
	}

	setText( part: string, text: string ) {
		if ( text !== this.text( part ) ) {
			this.texts.set( part, text );
		}
	}

	/**
	 * Name of a part of this kind, if the package has one.
	 * @param kind
	 */
	find( kind: string ): string | undefined {
		return this.partOf[ kind ];
	}

	/**
	 * Name of a part of this kind, created when missing.
	 * @param kind
	 */
	ensure( kind: PartKind ): string {
		const present = this.partOf[ kind ];
		if ( present ) {
			return present;
		}
		const folder = this.documentPart.slice(
			0,
			this.documentPart.lastIndexOf( '/' ) + 1
		);
		let name = `${ folder }${ kind }.xml`;
		for ( let i = 2; this.pkg.has( name ); i++ ) {
			name = `${ folder }${ kind }${ i }.xml`;
		}
		this.partOf[ kind ] = name;
		this.pkg.set( name, encodeXml( EMPTY_PARTS[ kind ] ) );
		this.addContentType( 'Override', name, PART_TYPES[ kind ].type );
		this.relate(
			PART_TYPES[ kind ].rel,
			`${ name.slice( folder.length ) }`
		);
		return name;
	}

	private addContentType(
		type: 'Override' | 'Default',
		name: string,
		value: string
	) {
		const part = '[Content_Types].xml';
		const source = this.text( part );
		const root = rootOf( source );
		const key = type === 'Override' ? 'PartName' : 'Extension';
		const wanted = type === 'Override' ? `/${ name }` : name;
		if (
			childElements( root ).some(
				( item ) =>
					attr( item, key )?.toLowerCase() === wanted.toLowerCase()
			)
		) {
			return;
		}
		const prefix = root.name.slice( 0, root.name.indexOf( ':' ) + 1 );
		// Defaults come first by custom; the schema allows any order.
		this.setText(
			part,
			insertInto(
				source,
				root,
				type === 'Default' ? 0 : root.children.length,
				`<${ prefix }${ type } ${ key }="${ escapeAttribute(
					wanted
				) }" ContentType="${ escapeAttribute( value ) }"/>`
			)
		);
	}

	/**
	 * Adds a relationship to a part.
	 *
	 * @param type     Relationship type URI.
	 * @param target   Target as written in the file.
	 * @param external Whether it is a URL.
	 * @param from     Part it belongs to; the main document by default.
	 * @return Its id.
	 */
	relate(
		type: string,
		target: string,
		external = false,
		from = this.documentPart
	): string {
		const key = `${ from } ${ type } ${ target }`;
		const present = this.relations.get( key );
		if ( present ) {
			return present;
		}
		const slash = from.lastIndexOf( '/' );
		const part = `${ from.slice( 0, slash + 1 ) }_rels/${ from.slice(
			slash + 1
		) }.rels`;
		if ( ! this.pkg.has( part ) && ! this.texts.has( part ) ) {
			this.texts.set(
				part,
				'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
			);
		}
		const source = this.text( part );
		const root = rootOf( source );
		const used = new Set(
			childElements( root ).map( ( item ) => attr( item, 'Id' ) )
		);
		let number = used.size + 1;
		while ( used.has( `rId${ number }` ) ) {
			number++;
		}
		const id = `rId${ number }`;
		const prefix = root.name.slice( 0, root.name.indexOf( ':' ) + 1 );
		this.setText(
			part,
			insertInto(
				source,
				root,
				root.children.length,
				`<${ prefix }Relationship Id="${ id }" Type="${ type }" Target="${ escapeAttribute(
					target
				) }"${ external ? ' TargetMode="External"' : '' }/>`
			)
		);
		this.relations.set( key, id );
		return id;
	}

	/**
	 * Drops a relationship of the main document, with the part it leads to.
	 * @param id
	 */
	unrelate( id: string ) {
		const slash = this.documentPart.lastIndexOf( '/' );
		const folder = this.documentPart.slice( 0, slash + 1 );
		const drop = (
			part: string,
			matches: ( item: XmlElement ) => boolean
		) => {
			const source = this.text( part );
			const items = childElements( rootOf( source ) ).filter( matches );
			this.setText(
				part,
				applySplices(
					source,
					items.map( ( { start, end } ) => ( {
						start,
						end,
						text: '',
					} ) )
				)
			);
			return items;
		};
		const rels = `${ folder }_rels/${ this.documentPart.slice(
			slash + 1
		) }.rels`;
		const [ relationship ] = drop(
			rels,
			( item ) => attr( item, 'Id' ) === id
		);
		if (
			! relationship ||
			attr( relationship, 'TargetMode' ) === 'External'
		) {
			return;
		}
		const target = attr( relationship, 'Target' ) ?? '';
		const name = target.startsWith( '/' )
			? target.slice( 1 )
			: folder + target.replace( /^\.\//, '' );
		if ( this.pkg.has( name ) ) {
			this.pkg.delete( name );
			drop(
				'[Content_Types].xml',
				( item ) => attr( item, 'PartName' ) === `/${ name }`
			);
		}
	}

	link( href: string, from?: string ): string {
		return this.relate( REL_HYPERLINK, href, true, from );
	}

	/**
	 * Relationship id of a picture on the web.
	 * @param url
	 * @param from
	 */
	externalImage( url: string, from?: string ): string {
		return this.relate( REL_IMAGE, url, true, from );
	}

	/**
	 * Relationship id of a picture, stored in the package when it is new.
	 * @param name
	 * @param bytes
	 * @param contentType
	 * @param from
	 */
	image(
		name: string,
		bytes: Uint8Array,
		contentType: string,
		from = this.documentPart
	): string {
		const folder = from.slice( 0, from.lastIndexOf( '/' ) + 1 );
		let part = name;
		if ( ! this.pkg.has( name ) ) {
			const extension =
				IMAGE_TYPES[ contentType ] ??
				/\.(png|jpe?g|gif|bmp|tiff?|webp|svg|emf|wmf)$/i.exec(
					name
				)?.[ 1 ] ??
				'png';
			for ( let i = 1; ; i++ ) {
				part = `${ folder }media/image${ i }.${ extension }`;
				if ( ! this.pkg.has( part ) ) {
					break;
				}
			}
			this.pkg.set( part, bytes );
			this.addContentType( 'Default', extension, contentType );
		}
		return this.relate(
			REL_IMAGE,
			part.startsWith( folder )
				? part.slice( folder.length )
				: `/${ part }`,
			false,
			from
		);
	}

	/**
	 * Id of a style, added when the document has none that fits.
	 *
	 * @param wanted `Heading1` … `Heading6`, `Quote`, `FootnoteText`, …
	 */
	style( wanted: string ): string {
		const part = this.ensure( 'styles' );
		const source = this.text( part );
		const root = rootOf( source );
		const level = /^Heading(\d)$/.exec( wanted )?.[ 1 ];
		const name = (
			level
				? `heading ${ level }`
				: wanted.replace( /([a-z])([A-Z])/g, '$1 $2' )
		).toLowerCase();
		const styles = childElements( root, 'w:style' );
		const found =
			styles.find(
				( item ) =>
					attr( child( item, 'w:name' ), 'w:val' )?.toLowerCase() ===
					name
			) ??
			styles.find( ( item ) => attr( item, 'w:styleId' ) === wanted );
		if ( found ) {
			return attr( found, 'w:styleId' ) ?? wanted;
		}
		const xml = level
			? headingStyle( Number( level ) )
			: EXTRA_STYLES[ wanted ];
		this.setText( part, appendTo( source, this.localise( xml, root ) ) );
		return wanted;
	}

	/**
	 * Our templates use `w:`; a file may use another prefix for it.
	 * @param xml
	 * @param root
	 */
	private localise( xml: string, root: XmlElement ): string {
		const prefix = root.name.slice( 0, root.name.indexOf( ':' ) + 1 );
		return prefix === 'w:'
			? xml
			: xml
					.replace( /(<\/?)w:/g, `$1${ prefix }` )
					.replace( / w:/g, ` ${ prefix || '' }` );
	}

	/**
	 * Id of a new list; the same key gives the same list.
	 * @param key
	 * @param ordered
	 * @param start
	 */
	list( key: string, ordered: boolean, start?: number ): string {
		const present = this.lists.get( key );
		if ( present ) {
			return present;
		}
		const part = this.ensure( 'numbering' );
		let source = this.text( part );
		let root = rootOf( source );
		const highest = ( tag: string, name: string ) =>
			Math.max(
				0,
				...childElements( root, tag ).map(
					( item ) => Number( attr( item, name ) ) || 0
				)
			);
		const abstractId = highest( 'w:abstractNum', 'w:abstractNumId' ) + 1;
		const id = String( highest( 'w:num', 'w:numId' ) + 1 );
		const firstNumber = root.children.findIndex(
			( item ) =>
				item.type === 'element' &&
				( item.tag === 'w:num' || item.tag === 'w:numIdMacAtCleanup' )
		);
		source = insertInto(
			source,
			root,
			firstNumber < 0 ? root.children.length : firstNumber,
			this.localise( abstractNumbering( abstractId, ordered ), root )
		);
		root = rootOf( source );
		const cleanup = root.children.findIndex(
			( item ) =>
				item.type === 'element' && item.tag === 'w:numIdMacAtCleanup'
		);
		source = insertInto(
			source,
			root,
			cleanup < 0 ? root.children.length : cleanup,
			this.localise(
				`<w:num w:numId="${ id }"><w:abstractNumId w:val="${ abstractId }"/>${
					start !== undefined && start !== 1
						? `<w:lvlOverride w:ilvl="0"><w:startOverride w:val="${ start }"/></w:lvlOverride>`
						: ''
				}</w:num>`,
				root
			)
		);
		this.setText( part, source );
		this.lists.set( key, id );
		return id;
	}

	/** Whether anything was added to the package or changed in it. */
	isChanged(): boolean {
		return this.hasChanges || this.texts.size > 0;
	}

	/** Puts every changed text back into the package. */
	commit(): OpcPackage {
		this.hasChanges ||= this.texts.size > 0;
		for ( const [ part, text ] of this.texts ) {
			this.pkg.set(
				part,
				encodeXml(
					this.withUniqueIds( text, this.sources.get( part ) ?? '' ),
					this.encodings.get( part ) ?? 'utf-8'
				)
			);
		}
		this.texts.clear();
		return this.pkg;
	}

	/**
	 * Gives a new id to a revision that shares its id with another one, unless
	 * the original part had as many of them.
	 * @param text   The new part.
	 * @param source The original part.
	 */
	private withUniqueIds( text: string, source: string ): string {
		const allowed = new Map< string, number >();
		for ( const [ , , id ] of source.matchAll( REVISION_ID ) ) {
			allowed.set( id, ( allowed.get( id ) ?? 0 ) + 1 );
		}
		const seen = new Map< string, number >();
		return text.replace(
			REVISION_ID,
			( tag: string, before: string, id: string ) => {
				const count = ( seen.get( id ) ?? 0 ) + 1;
				seen.set( id, count );
				return count > Math.max( 1, allowed.get( id ) ?? 1 )
					? before + this.freshId() + tag.slice( -1 )
					: tag;
			}
		);
	}
}
