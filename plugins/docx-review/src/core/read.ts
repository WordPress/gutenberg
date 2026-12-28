/**
 * Reads a Word file into the neutral model of `types.ts`.
 *
 * Rule zero: whatever is not in the model gets an entry in `losses`.
 */
import { appendAll } from './append-all.ts';
import { externalNotice, externalParts } from './external.ts';
import type {
	Change,
	ChangeKind,
	DocBlock,
	DocxComment,
	DocxDocument,
	FootnoteBody,
	ImageRef,
	Inline,
	Paragraph,
	ParagraphFormat,
	Table,
	TableCell,
	TableRow,
	TextFormat,
} from './types.ts';
import { importText } from './read-import.ts';
import { LossList } from './read-losses.ts';
import { Styles, changedProperties, onOff } from './read-styles.ts';
import { symbolFontText, symbolText } from './read-symbols.ts';
import {
	attr,
	canonicalPrefix,
	child,
	childElements,
	decodeXml,
	descendants,
	lookupNamespace,
	parseXml,
	textContent,
} from './xml.ts';
import type { XmlElement } from './xml.ts';
import { DocxError, openPackage, isZip } from './zip.ts';
import type { PackageLimits, Relationship, OpcPackage } from './zip.ts';

export { DocxError } from './zip.ts';

export interface SourcePart {
	source: string;
	encoding: string;
	root: XmlElement;
}

/** Where everything in the model comes from, for the writer. */
export interface SourceIndex {
	package: OpcPackage;
	/** Part name of the main document. */
	documentPart: string;
	/** Every XML part that was parsed, by part name. */
	parts: Record< string, SourcePart >;
	/** Part name of `comments`, `commentsExtended`, `footnotes`, … */
	partOf: Record< string, string >;
	/** `w:p`, `w:tbl`, `w:tr`, `w:tc` or opaque element of a structural key. */
	nodes: Map< string, XmlElement >;
	/**
	 * All `w:p`, in order, of a paragraph made of several: the marks of all but
	 * the last are hidden. By the key of the last one, which is the block's.
	 */
	joined: Map< string, XmlElement[] >;
	/** Every revision element folded into a change, by change id. */
	changeNodes: Map< string, XmlElement[] >;
	/** `w:comment` by comment id. */
	commentNodes: Map< string, XmlElement >;
}

/**
 * Reads a file. Throws `DocxError` only when it cannot be opened at all.
 * @param bytes
 * @param limits
 */
export function readDocx(
	bytes: Uint8Array,
	limits?: PackageLimits
): DocxDocument {
	return readDocxWithSource( bytes, limits ).doc;
}

export function readDocxWithSource(
	bytes: Uint8Array,
	limits?: PackageLimits
): { doc: DocxDocument; index: SourceIndex } {
	return new Reader( bytes, limits ).read();
}

/** Files in files in files. */
const MAX_IMPORT_DEPTH = 3;

const REVISION_KINDS: Record< string, ChangeKind > = {
	'w:ins': 'insert',
	'w:del': 'delete',
	'w:moveFrom': 'move-from',
	'w:moveTo': 'move-to',
};

const REVISION_TAGS = new Set( [
	...Object.keys( REVISION_KINDS ),
	'w:rPrChange',
	'w:pPrChange',
	'w:tblPrChange',
	'w:trPrChange',
	'w:tcPrChange',
	'w:tblPrExChange',
	'w:tblGridChange',
	'w:sectPrChange',
	'w:numberingChange',
	'w:cellIns',
	'w:cellDel',
	'w:cellMerge',
] );

/** Marks without content of their own that carry no information to report. */
const SILENT = new Set( [
	'w:proofErr',
	'w:lastRenderedPageBreak',
	'w:annotationRef',
	'w:footnoteRef',
	'w:endnoteRef',
	'w:separator',
	'w:continuationSeparator',
	'w:pPr',
	'w:rPr',
	'w:sdtPr',
	'w:sdtEndPr',
	'w:customXmlPr',
	'w:smartTagPr',
	'w:tblPr',
	'w:tblGrid',
	'w:tblPrEx',
	'w:trPr',
	'w:tcPr',
	'w:fldData',
	'w:ffData',
] );

const RUN_TEXT_EFFECTS = new Set( [
	'w:smallCaps',
	'w:shadow',
	'w:outline',
	'w:emboss',
	'w:imprint',
	'w:effect',
	'w:bdr',
	'w:em',
	'w:position',
	'w:fitText',
	'w:eastAsianLayout',
	'w14:glow',
	'w14:shadow',
	'w14:reflection',
	'w14:textOutline',
	'w14:textFill',
	'w14:scene3d',
	'w14:props3d',
] );
const RUN_APPEARANCE = new Set( [
	'w:rFonts',
	'w:sz',
	'w:szCs',
	'w:spacing',
	'w:w',
	'w:kern',
] );
const RUN_KNOWN = new Set(
	[
		...[
			'rStyle',
			'b',
			'bCs',
			'i',
			'iCs',
			'u',
			'color',
			'highlight',
			'shd',
		],
		...[
			'vertAlign',
			'strike',
			'caps',
			'dstrike',
			'vanish',
			'webHidden',
			'noProof',
		],
		...[ 'lang', 'rtl', 'cs', 'snapToGrid', 'specVanish', 'oMath', 'ins' ],
		...[ 'del', 'moveFrom', 'moveTo', 'rPrChange' ],
	].map( ( name ) => `w:${ name }` )
);
const PARAGRAPH_KNOWN = new Set(
	[
		...[
			'pStyle',
			'jc',
			'numPr',
			'outlineLvl',
			'rPr',
			'pPrChange',
			'sectPr',
		],
		...[ 'pageBreakBefore', 'framePr', 'bidi', 'cnfStyle', 'divId' ],
		...[ 'suppressAutoHyphens', 'suppressLineNumbers', 'keepNext' ],
		...[
			'keepLines',
			'widowControl',
			'kinsoku',
			'wordWrap',
			'overflowPunct',
		],
		...[ 'topLinePunct', 'autoSpaceDE', 'autoSpaceDN', 'adjustRightInd' ],
		...[ 'snapToGrid', 'mirrorIndents', 'textboxTightWrap', 'collapsed' ],
	].map( ( name ) => `w:${ name }` )
);
const PARAGRAPH_APPEARANCE = new Set(
	[
		...[ 'spacing', 'ind', 'contextualSpacing', 'pBdr', 'shd', 'tabs' ],
		...[ 'textAlignment', 'textDirection', 'suppressOverlap' ],
	].map( ( name ) => `w:${ name }` )
);

/** Prefixes in `mc:Choice Requires` whose content this reader understands. */
const UNDERSTOOD = new Set( [
	...[ 'w14', 'w15', 'w16', 'w16cex', 'w16cid', 'w16du', 'w16se', 'wp14' ],
	...[ 'wps', 'wpg', 'wpc', 'a14' ],
] );

interface Revision {
	kind: ChangeKind;
	author: string;
	date?: string;
	wordId?: string;
	moveName?: string;
	/** Distinguishes format changes with a different effect. */
	extra?: string;
	node: XmlElement;
	id?: string;
	/** Waits for the result of a field. */
	deferred?: boolean;
}

interface Field {
	inResult: boolean;
	code: string;
	deletedCode: string;
	href?: string;
	shown: boolean;
	silent?: boolean;
	begin: XmlElement;
	/**
	 * Revisions on both ends of the field. Word leaves them out on the result
	 * in between, but a field is inserted or deleted as one.
	 */
	revisions: Revision[];
}

/** State of one flow of text: the body, or one footnote. */
interface Story {
	fields: Field[];
	unbalanced: Set< XmlElement >;
	/** The last `w:fldChar` of the field that starts with this one. */
	fieldEnds: Map< XmlElement, XmlElement >;
	relationships: Map< string, Relationship >;
	revisions: Revision[];
	/** Changes on what came directly before: they can be continued. */
	adjacent: Map< string, string >;
	comments: Set< string >;
	/** Comments opened between paragraphs. */
	pendingComments: string[];
	moves: Map< string, { name: string; kind: string } >;
	lastKey?: string;
	links: Array< string | undefined >;
}

interface ParagraphState {
	paragraph: Paragraph;
	story: Story;
}

class Reader {
	bytes: Uint8Array;
	package: OpcPackage;
	losses = new LossList();
	changes: Record< string, Change > = {};
	changeCount = 0;
	comments = new Map< string, DocxComment >();
	media: DocxDocument[ 'media' ] = {};
	styles!: Styles;
	index: SourceIndex;
	/** Footnotes and endnotes in the order they are referred to. */
	noteOrder: Array< { id: string; noteType: 'footnote' | 'endnote' } > = [];
	/** Notes of files embedded in this one. */
	importedNotes: FootnoteBody[] = [];
	/** Whether the file says which comments are replies. */
	hasThreads = false;
	/** Tables right after a table, and the marks in between, by that table. */
	touching = new Map< XmlElement, XmlElement[] >();
	/** Paragraphs with a hidden mark that the next `w:p` belongs to. */
	private runsOn = new Set< XmlElement >();
	/** Key of the block that such a paragraph became part of. */
	private joinedInto = new Map< string, string >();
	/** Comes before every id from an embedded file, '' in the file itself. */
	scope: string;

	constructor( bytes: Uint8Array, limits?: PackageLimits, scope = '' ) {
		this.bytes = bytes;
		this.scope = scope;
		this.package = openPackage( bytes, limits );
		this.index = {
			package: this.package,
			documentPart: '',
			parts: {},
			partOf: {},
			nodes: new Map(),
			joined: new Map(),
			changeNodes: new Map(),
			commentNodes: new Map(),
		};
	}

	read(): { doc: DocxDocument; index: SourceIndex } {
		const part = this.findDocumentPart();
		const root = this.parsePart( part )!;
		this.index.documentPart = part;
		const body = child( root, 'w:body' );
		if ( root.tag !== 'w:document' || ! body ) {
			throw new DocxError( 'not-a-docx', 'This is not a Word file.' );
		}
		const relationships = this.relationshipsOf( part );
		const related = ( kind: string, fallback: string ) => {
			for ( const relationship of relationships.values() ) {
				if (
					relationship.kind === kind &&
					! relationship.external &&
					this.package.has( relationship.target )
				) {
					return this.package.resolve( relationship.target );
				}
			}
			const folder = part.slice( 0, part.lastIndexOf( '/' ) + 1 );
			return this.package.resolve( folder + fallback );
		};
		for ( const [ kind, file ] of [
			[ 'styles', 'styles.xml' ],
			[ 'numbering', 'numbering.xml' ],
			[ 'comments', 'comments.xml' ],
			[ 'commentsExtended', 'commentsExtended.xml' ],
			[ 'commentsIds', 'commentsIds.xml' ],
			[ 'people', 'people.xml' ],
			[ 'footnotes', 'footnotes.xml' ],
			[ 'endnotes', 'endnotes.xml' ],
			[ 'settings', 'settings.xml' ],
		] ) {
			const name = related( kind, file );
			if ( name && this.parsePart( name ) ) {
				this.index.partOf[ kind ] = name;
			}
		}
		this.hasThreads =
			!! related( 'commentsExtended', 'commentsExtended.xml' ) ||
			[ ...relationships.values() ].some(
				( { kind } ) => kind === 'commentsExtended'
			);
		for ( const name of this.package.damaged ) {
			this.losses.add( 'damaged-bytes', name, {
				severity: 'lost',
				detail: name,
			} );
		}
		for ( const { kind, target, external } of relationships.values() ) {
			if (
				/^(?:styles|numbering|comments|footnotes|endnotes|header|footer)$/.test(
					kind
				) &&
				! external &&
				! this.package.has( target )
			) {
				this.losses.add( 'missing-part', target, {
					severity: 'lost',
					detail: kind,
				} );
			}
		}
		this.styles = new Styles(
			this.rootOf( 'styles' ),
			this.rootOf( 'numbering' )
		);
		this.readComments();

		const story = this.newStory( body, relationships );
		const blocks: DocBlock[] = [];
		// Damaged files can have more than one body; none may get lost.
		childElements( root, 'w:body' ).forEach( ( item, at ) => {
			appendAll(
				blocks,
				this.readBlocks(
					item,
					this.scope || ( at ? `body${ at + 1 }` : 'body' ),
					story
				)
			);
		} );
		this.finishStory( story );
		const footnotes = this.readNotes();
		this.finishComments();
		this.reportParts( relationships );

		return {
			doc: {
				source: this.bytes,
				title: this.title(),
				producer: this.producer( root ),
				blocks,
				footnotes,
				changes: this.changes,
				comments: [ ...this.comments.values() ],
				media: this.media,
				losses: this.losses.list(),
			},
			index: this.index,
		};
	}

	// Parts.

	private findDocumentPart(): string {
		let relationships = new Map< string, Relationship >();
		try {
			relationships = this.package.relationships( '' );
		} catch {
			this.losses.add( 'damaged-part', '_rels/.rels' );
		}
		for ( const { kind, target } of relationships.values() ) {
			const name = this.package.resolve( target );
			if ( kind === 'officeDocument' && name ) {
				return name;
			}
		}
		const name =
			this.package.resolve( 'word/document.xml' ) ??
			this.package
				.names()
				.find( ( item ) =>
					/wordprocessingml\.(?:document|template)\.main|ms-word\.(?:document|template)\.macroEnabled\.main/i.test(
						this.package.contentType( item )
					)
				);
		if ( ! name ) {
			if (
				this.package.names().some( ( item ) => /^word\//i.test( item ) )
			) {
				throw new DocxError(
					'damaged',
					'This file is damaged: the part with its text is missing.'
				);
			}
			throw new DocxError( 'not-a-docx', 'This is not a Word file.' );
		}
		return name;
	}

	private parsePart( name: string ): XmlElement | undefined {
		const known = this.index.parts[ name ];
		if ( known ) {
			return known.root;
		}
		const bytes = this.package.get( name );
		if ( ! bytes ) {
			return undefined;
		}
		try {
			const { text, encoding } = decodeXml( bytes );
			const { root } = parseXml( text );
			this.index.parts[ name ] = { source: text, encoding, root };
			return root;
		} catch {
			if ( ! this.index.documentPart ) {
				throw new DocxError(
					'damaged',
					'This file is damaged: its text cannot be read.'
				);
			}
			this.losses.add( 'damaged-part', name, { detail: name } );
			return undefined;
		}
	}

	private rootOf( kind: string ): XmlElement | undefined {
		return this.index.parts[ this.index.partOf[ kind ] ]?.root;
	}

	private relationshipsOf( part: string ): Map< string, Relationship > {
		try {
			return this.package.relationships( part );
		} catch {
			this.losses.add( 'damaged-part', part, {
				detail: `links and images of ${ part }`,
			} );
			return new Map();
		}
	}

	private title(): string | undefined {
		const name = this.package.resolve( 'docProps/core.xml' );
		const root = name && this.parsePart( name );
		const title = root ? child( root, 'dc:title' ) : undefined;
		return ( title && textContent( title ).trim() ) || undefined;
	}

	private producer( root: XmlElement ): DocxDocument[ 'producer' ] {
		const name = this.package.resolve( 'docProps/app.xml' );
		const app = name ? this.parsePart( name ) : undefined;
		const application = textContentOf( child( app, 'ep:Application' ) );
		if ( /libreoffice|openoffice/i.test( application ) ) {
			return 'libreoffice';
		}
		if ( /google/i.test( application ) ) {
			return 'google-docs';
		}
		if ( /microsoft|word/i.test( application ) ) {
			return 'word';
		}
		// Google Docs writes no application name but zeroes every rsid.
		for ( const paragraph of descendants( root, 'w:p' ) ) {
			return attr( paragraph, 'w:rsidDel' ) === '00000000' &&
				attr( paragraph, 'w:rsidR' ) === '00000000'
				? 'google-docs'
				: 'unknown';
		}
		return 'unknown';
	}

	private reportExternalContent() {
		const parts = externalParts( this.package );
		const notice = externalNotice( parts );
		if ( notice ) {
			if ( parts.some( ( { kind } ) => kind === 'picture' ) ) {
				notice.message +=
					' A placeholder stands in for a linked picture in the text.';
			}
			this.losses.put( notice );
		}
	}

	private reportParts( relationships: Map< string, Relationship > ) {
		this.reportExternalContent();
		for ( const { kind, target } of relationships.values() ) {
			if ( kind !== 'header' && kind !== 'footer' ) {
				continue;
			}
			const name = this.package.resolve( target );
			const root = name ? this.parsePart( name ) : undefined;
			if ( ! root ) {
				continue;
			}
			const shows = [ ...descendants( root ) ].some(
				( node ) =>
					node.tag === 'w:drawing' ||
					node.tag === 'w:pict' ||
					node.tag === 'w:fldSimple' ||
					node.tag === 'w:instrText' ||
					( ( node.tag === 'w:t' || node.tag === 'w:delText' ) &&
						textContent( node ).trim() !== '' )
			);
			if ( shows ) {
				this.losses.add(
					kind === 'header' ? 'page-header' : 'page-footer',
					name,
					{ example: beginning( plainText( root ) ) }
				);
			}
			this.reportHiddenRevisions( root, name!, `page ${ kind }s` );
		}
		const settings = this.rootOf( 'settings' );
		if ( child( settings, 'w:documentProtection' ) ) {
			this.losses.add( 'editing-permission' );
		}
		for ( const name of this.package.names() ) {
			if ( /vbaProject\.bin$/i.test( name ) ) {
				this.losses.add( 'macros', name );
			} else if ( /glossary\/document\.xml$/i.test( name ) ) {
				this.losses.add( 'glossary', name );
			} else if ( /^_xmlsignatures\/sig/i.test( name ) ) {
				this.losses.add( 'signature', name, { severity: 'lost' } );
			}
		}
	}

	/**
	 * Accepting or rejecting everything in WordPress does not reach these.
	 *
	 * @param root
	 * @param key
	 * @param place
	 */
	private reportHiddenRevisions(
		root: XmlElement,
		key: string,
		place: string
	) {
		const who = new Map< string, number >();
		let count = 0;
		for ( const node of descendants( root ) ) {
			if ( REVISION_TAGS.has( node.tag ) ) {
				const author = attr( node, 'w:author' ) || 'Unknown';
				who.set( author, ( who.get( author ) ?? 0 ) + 1 );
				count++;
			}
		}
		if ( count ) {
			this.losses.add( 'hidden-tracked-change', key, {
				count,
				detail: place,
				who,
			} );
		}
	}

	// Stories.

	private newStory(
		root: XmlElement,
		relationships: Map< string, Relationship >
	): Story {
		return {
			fields: [],
			...matchFields( root ),
			relationships,
			revisions: [],
			adjacent: new Map(),
			comments: new Set(),
			pendingComments: [],
			moves: new Map(),
			links: [],
		};
	}

	private finishStory( story: Story ) {
		for ( const id of [ ...story.comments ] ) {
			this.endComment( id, story );
		}
	}

	/**
	 * Notes that something with these revisions comes next, and returns their
	 * change ids. A revision of the same kind, author and date as one on the
	 * directly preceding content continues it.
	 * @param story
	 * @param revisions
	 */
	private track( story: Story, revisions: Revision[] ): string[] {
		const next = new Map< string, string >();
		const ids: string[] = [];
		for ( const revision of revisions ) {
			const key = [
				revision.kind,
				revision.author,
				revision.date ?? '',
				revision.moveName ?? '',
				revision.extra ?? '',
			].join( '\n' );
			if ( revision.id === undefined ) {
				revision.id = story.adjacent.get( key ) ?? next.get( key );
				if ( revision.id === undefined ) {
					revision.id = this.newChange( revision );
				} else {
					this.fold( revision.id, revision );
				}
			}
			next.set( key, revision.id );
			if ( ! ids.includes( revision.id ) ) {
				ids.push( revision.id );
			}
		}
		story.adjacent = next;
		return ids;
	}

	private newChange( revision: Revision ): string {
		const id = `r${ ++this.changeCount }`;
		const change: Change = {
			id,
			kind: revision.kind,
			author: revision.author,
			wordIds: [],
		};
		if ( revision.date !== undefined ) {
			change.date = revision.date;
		}
		if ( revision.moveName !== undefined ) {
			change.moveName = revision.moveName;
		}
		this.changes[ id ] = change;
		this.index.changeNodes.set( id, [] );
		this.fold( id, revision );
		return id;
	}

	private fold( id: string, revision: Revision ) {
		const { wordIds } = this.changes[ id ];
		if (
			revision.wordId !== undefined &&
			! wordIds.includes( revision.wordId )
		) {
			wordIds.push( revision.wordId );
		}
		this.index.changeNodes.get( id )!.push( revision.node );
	}

	private revision(
		node: XmlElement,
		kind: ChangeKind,
		story?: Story
	): Revision {
		const revision: Revision = {
			kind,
			author: attr( node, 'w:author' ) ?? '',
			date: attr( node, 'w:date' ),
			wordId: attr( node, 'w:id' ),
			node,
		};
		if ( story && ( kind === 'move-from' || kind === 'move-to' ) ) {
			for ( const move of story.moves.values() ) {
				if ( move.kind === kind ) {
					revision.moveName = move.name;
				}
			}
		}
		return revision;
	}

	/**
	 * A revision was left without having shown anything.
	 * @param story
	 * @param revision
	 * @param key
	 */
	private closeRevision( story: Story, revision: Revision, key?: string ) {
		if (
			revision.id === undefined &&
			! revision.deferred &&
			childElements( revision.node ).length
		) {
			// Only field codes or marks: join the change next to it, if any.
			for ( const id of story.adjacent.values() ) {
				const change = this.changes[ id ];
				if (
					change.kind === revision.kind &&
					change.author === revision.author &&
					change.date === revision.date
				) {
					revision.id = id;
					this.fold( id, revision );
					return;
				}
			}
			this.losses.add( 'hidden-tracked-change', key, {
				detail: 'field codes and marks',
				who: new Map( [ [ revision.author || 'Unknown', 1 ] ] ),
			} );
		}
	}

	// Markers that can appear at every level.

	/**
	 * Handles range markers. Returns false when the element is not one.
	 * @param node
	 * @param story
	 * @param key
	 */
	private marker( node: XmlElement, story: Story, key?: string ): boolean {
		switch ( node.tag ) {
			case 'w:commentRangeStart':
				this.startComment( this.idOf( node ), story, key );
				return true;
			case 'w:commentRangeEnd':
				this.endComment( this.idOf( node ), story, key );
				return true;
			case 'w:moveFromRangeStart':
			case 'w:moveToRangeStart':
				story.moves.set(
					node.tag.slice( 2, 7 ) + attr( node, 'w:id' ),
					{
						name: attr( node, 'w:name' ) ?? '',
						kind:
							node.tag === 'w:moveFromRangeStart'
								? 'move-from'
								: 'move-to',
					}
				);
				return true;
			case 'w:moveFromRangeEnd':
			case 'w:moveToRangeEnd':
				story.moves.delete(
					node.tag.slice( 2, 7 ) + attr( node, 'w:id' )
				);
				return true;
			case 'w:bookmarkStart':
				if ( ! /^_/.test( attr( node, 'w:name' ) ?? '_' ) ) {
					this.losses.add( 'bookmark', key ?? story.lastKey );
				}
				return true;
			case 'w:bookmarkEnd':
			case 'w:permEnd':
				return true;
			case 'w:permStart':
				this.losses.add( 'editing-permission', key ?? story.lastKey );
				return true;
			case 'w:customXmlInsRangeStart':
			case 'w:customXmlDelRangeStart':
			case 'w:customXmlMoveFromRangeStart':
			case 'w:customXmlMoveToRangeStart':
				this.losses.add(
					'content-control-change',
					key ?? story.lastKey
				);
				return true;
			case 'w:customXmlInsRangeEnd':
			case 'w:customXmlDelRangeEnd':
			case 'w:customXmlMoveFromRangeEnd':
			case 'w:customXmlMoveToRangeEnd':
				return true;
		}
		return SILENT.has( node.tag );
	}

	private startComment( id: string, story: Story, key?: string ) {
		const comment = this.comments.get( id );
		if ( ! comment ) {
			return;
		}
		story.comments.add( id );
		if ( key ) {
			comment.startKey ??= key;
		} else {
			story.pendingComments.push( id );
		}
	}

	private endComment( id: string, story: Story, key?: string ) {
		if ( ! story.comments.delete( id ) ) {
			return;
		}
		const comment = this.comments.get( id );
		if ( comment ) {
			comment.endKey = key ?? story.lastKey ?? comment.startKey;
		}
		story.pendingComments = story.pendingComments.filter(
			( item ) => item !== id
		);
	}

	private idOf( node: XmlElement ): string {
		const id = attr( node, 'w:id' ) ?? '';
		return this.scope ? `${ this.scope }#${ id }` : id;
	}

	private enterKey( key: string, story: Story ) {
		story.lastKey = key;
		for ( const id of story.pendingComments ) {
			this.comments.get( id )!.startKey ??= key;
		}
		story.pendingComments = [];
	}

	// Blocks.

	/**
	 * Visits the children of a container, looking through content controls,
	 * custom XML, revision wrappers and alternate content.
	 * @param container
	 * @param story
	 * @param visit
	 */
	private walk(
		container: XmlElement,
		story: Story,
		visit: ( node: XmlElement ) => void
	) {
		const nodes = childElements( container );
		for ( let at = 0; at < nodes.length; at++ ) {
			const node = nodes[ at ];
			switch ( node.tag ) {
				case 'w:tbl': {
					const last = lastTouching( nodes, at );
					if ( last > at ) {
						this.touching.set(
							node,
							nodes.slice( at + 1, last + 1 )
						);
						at = last;
					}
					visit( node );
					break;
				}
				case 'w:p':
					if ( runsOnInto( nodes, at ) ) {
						this.runsOn.add( node );
					}
					visit( node );
					break;
				case 'w:sdt':
					this.losses.add( 'content-control', story.lastKey );
					for ( const content of childElements(
						node,
						'w:sdtContent'
					) ) {
						this.walk( content, story, visit );
					}
					break;
				case 'w:customXml':
				case 'w:smartTag':
					this.losses.add( 'custom-xml-markup', story.lastKey );
					this.walk( node, story, visit );
					break;
				case 'mc:AlternateContent': {
					const branch = this.branch( node, story.lastKey );
					if ( branch ) {
						this.walk( branch, story, visit );
					}
					break;
				}
				case 'w:ins':
				case 'w:del':
				case 'w:moveFrom':
				case 'w:moveTo': {
					const revision = this.revision(
						node,
						REVISION_KINDS[ node.tag ],
						story
					);
					story.revisions.push( revision );
					this.walk( node, story, visit );
					story.revisions.pop();
					this.closeRevision( story, revision, story.lastKey );
					break;
				}
				default:
					visit( node );
			}
		}
	}

	private branch(
		node: XmlElement,
		key: string | undefined
	): XmlElement | undefined {
		for ( const choice of childElements( node, 'mc:Choice' ) ) {
			const requires = ( attr( choice, 'Requires' ) ?? '' )
				.split( /\s+/ )
				.filter( Boolean );
			if (
				requires.every( ( prefix ) =>
					UNDERSTOOD.has(
						canonicalPrefix(
							lookupNamespace( choice, prefix ) ?? ''
						) ?? ''
					)
				)
			) {
				return choice;
			}
		}
		const fallback = child( node, 'mc:Fallback' );
		if ( ! fallback ) {
			this.losses.add( 'alternate-content', key );
		}
		return fallback;
	}

	private readBlocks(
		container: XmlElement,
		prefix: string,
		story: Story
	): DocBlock[] {
		const blocks: DocBlock[] = [];
		let count = 0;
		let parts: Paragraph[] = [];
		this.walk( container, story, ( node ) => {
			switch ( node.tag ) {
				case 'w:p':
				case 'w:tbl':
				case 'w:altChunk':
				case 'w:subDoc':
				case 'm:oMathPara':
				case 'm:oMath':
				case 'w:r': {
					const key = `${ prefix }/${ count++ }`;
					this.index.nodes.set( key, node );
					this.enterKey( key, story );
					if ( node.tag === 'w:altChunk' ) {
						appendAll(
							blocks,
							this.readImport( node, key, story )
						);
					} else if ( node.tag === 'w:tbl' ) {
						const sources = [ { node, key } ];
						for ( const next of this.touching.get( node ) ?? [] ) {
							const isTable = next.tag === 'w:tbl';
							const nextKey = isTable
								? `${ prefix }/${ count++ }`
								: key;
							if ( isTable ) {
								this.index.nodes.set( nextKey, next );
							}
							sources.push( { node: next, key: nextKey } );
						}
						blocks.push( this.readTable( sources, key, story ) );
					} else if ( node.tag === 'w:p' ) {
						parts.push( this.readParagraph( node, key, story ) );
						if ( ! this.runsOn.has( node ) ) {
							blocks.push( this.joinParagraphs( parts ) );
							parts = [];
						}
					} else {
						blocks.push( this.readBlock( node, key, story ) );
					}
					break;
				}
				case 'w:sectPr':
					this.readSection( node, prefix );
					break;
				default:
					if ( ! this.marker( node, story ) ) {
						this.losses.add( 'unknown-element', prefix, {
							detail: node.name,
						} );
						appendAll(
							blocks,
							this.readBlocks(
								node,
								`${ prefix }/${ count++ }`,
								story
							)
						);
					}
			}
		} );
		return blocks;
	}

	/**
	 * Makes one paragraph of several of which all but the last have a hidden
	 * mark. As in Google Docs, the last one says what it is, and a tracked
	 * change of a hidden mark does not separate them.
	 *
	 * @param parts
	 */
	private joinParagraphs( parts: Paragraph[] ): Paragraph {
		const last = parts[ parts.length - 1 ];
		// Two list items on one line are one item with one number.
		const counted = [ ...parts ]
			.reverse()
			.find( ( part ) => this.countNumber( part ) );
		if ( counted && counted !== last ) {
			const { format, formatChange } = counted;
			const before = formatChange?.before ?? format;
			last.format.hiddenList = format.list ?? format.hiddenList;
			if ( last.formatChange ) {
				last.formatChange.before.hiddenList =
					before.list ?? before.hiddenList;
			}
		}
		if ( parts.length > 1 ) {
			last.inlines = parts.flatMap( ( { inlines } ) => inlines );
			this.index.joined.set(
				last.key,
				parts.map( ( { key } ) => this.index.nodes.get( key )! )
			);
			for ( const { key } of parts.slice( 0, -1 ) ) {
				this.joinedInto.set( key, last.key );
			}
			this.losses.add( 'hidden-paragraph-mark', last.key );
		}
		return last;
	}

	private readBlock( node: XmlElement, key: string, story: Story ): DocBlock {
		if ( node.tag === 'w:subDoc' ) {
			this.losses.add( 'subdocument', key, { severity: 'lost' } );
			story.adjacent = new Map();
			return {
				type: 'opaque',
				key,
				element: node.tag,
				label: '[Linked document]',
			};
		}
		// Runs and equations directly in the body: an implied paragraph.
		const paragraph: Paragraph = {
			type: 'paragraph',
			key,
			format: this.styles.paragraph( undefined ),
			inlines: [],
			markChanges: [],
		};
		this.inline( node, { paragraph, story } );
		return paragraph;
	}

	/**
	 * The content of another file put in with "Text from file". Word takes it
	 * apart the next time it saves the document.
	 *
	 * @param node
	 * @param key
	 * @param story
	 */
	private readImport(
		node: XmlElement,
		key: string,
		story: Story
	): DocBlock[] {
		story.adjacent = new Map();
		const relationship = story.relationships.get(
			attr( node, 'r:id' ) ?? ''
		);
		const part =
			relationship && ! relationship.external
				? this.package.resolve( relationship.target )
				: undefined;
		const bytes = part ? this.package.get( part ) : undefined;
		const type = part ? this.package.contentType( part ) : '';
		try {
			if ( bytes && isZip( bytes ) ) {
				if ( key.split( '/import' ).length > MAX_IMPORT_DEPTH ) {
					throw new DocxError( 'too-large', 'Too many files.' );
				}
				const blocks = this.readImportedDocx( bytes, key );
				this.losses.add( 'imported-file', key );
				return blocks;
			}
			const blocks =
				bytes && importText( bytes, type, `${ key }/import` );
			if ( blocks ) {
				this.losses.add( 'imported-file', key );
				return blocks;
			}
		} catch ( error ) {
			if ( ! ( error instanceof DocxError ) ) {
				throw error;
			}
		}
		this.losses.add( 'imported-file-missing', key, {
			severity: 'lost',
			detail: part ?? relationship?.target,
		} );
		return [
			{
				type: 'opaque',
				key,
				element: node.tag,
				label: '[Text of an embedded file is missing here]',
			},
		];
	}

	private readImportedDocx( bytes: Uint8Array, key: string ): DocBlock[] {
		const reader = new Reader(
			bytes,
			{ maxBytes: 64 * 1024 * 1024 },
			`${ key }/import`
		);
		reader.changeCount = this.changeCount;
		const { doc } = reader.read();
		this.changeCount = reader.changeCount;
		for ( const [ id, change ] of Object.entries( doc.changes ) ) {
			this.changes[ id ] = change;
			this.index.changeNodes.set( id, [] );
		}
		for ( const comment of doc.comments ) {
			this.comments.set( comment.id, comment );
		}
		Object.assign( this.media, doc.media );
		appendAll( this.importedNotes, doc.footnotes );
		appendAll( this.noteOrder, reader.noteOrder );
		this.losses.merge( reader.losses );
		return doc.blocks;
	}

	private readSection( node: XmlElement, key: string ) {
		this.losses.add( 'page-layout', key );
		for ( const change of childElements( node, 'w:sectPrChange' ) ) {
			this.newChange( this.revision( change, 'section-format' ) );
			this.losses.add( 'section-format-change', key );
		}
	}

	private readParagraph(
		node: XmlElement,
		key: string,
		story: Story
	): Paragraph {
		const pPr = child( node, 'w:pPr' );
		const paragraph: Paragraph = {
			type: 'paragraph',
			key,
			format: this.styles.paragraph( pPr ),
			inlines: [],
			markChanges: [],
		};
		const mark = child( pPr, 'w:rPr' );
		this.reportParagraph( pPr, paragraph, key );

		const state: ParagraphState = { paragraph, story };
		this.inlines( node, state );

		// The paragraph mark comes after the text.
		const revisions = [ ...story.revisions ];
		for ( const item of childElements( mark ) ) {
			const kind = REVISION_KINDS[ item.tag ];
			if ( kind ) {
				revisions.push( this.revision( item, kind, story ) );
			} else if ( item.tag === 'w:rPrChange' ) {
				this.hiddenFormat( item, mark, key, 'paragraph mark: ' );
			}
		}
		// An inserted mark can be deleted again, not the other way round.
		revisions.sort(
			( a, b ) => Number( isRemoval( a ) ) - Number( isRemoval( b ) )
		);
		paragraph.markChanges = this.track( story, revisions );

		this.readParagraphChange( pPr, paragraph, key );
		const section = child( pPr, 'w:sectPr' );
		if ( section ) {
			this.losses.add( 'section-break', key );
			this.readSection( section, key );
		}
		return paragraph;
	}

	/**
	 * Works out the number in front of a paragraph.
	 *
	 * @param paragraph
	 * @return Whether it counts as an item.
	 */
	private countNumber( paragraph: Paragraph ): boolean {
		const list = this.styles.numbering(
			child( this.index.nodes.get( paragraph.key ), 'w:pPr' )
		);
		const isRemoved = paragraph.markChanges.some( ( id ) =>
			isRemoval( this.changes[ id ] )
		);
		if ( ! list || isRemoved ) {
			return false;
		}
		const number = this.styles.countItem( list.numId, list.level );
		if ( ! number || ! list.ordered ) {
			return true;
		}
		const { key, format } = paragraph;
		const text = paragraph.inlines
			.map( ( inline ) => ( inline.type === 'text' ? inline.text : '' ) )
			.join( '' )
			.trim();
		const example = `${ number.label } ${
			text.length > 40 ? `${ text.slice( 0, 40 ).trimEnd() }…` : text
		}`.trim();
		if ( format.heading ) {
			format.hiddenList!.start = number.value;
			if ( number.label.trim() ) {
				this.losses.add( 'heading-numbering', key, { example } );
			}
		} else if ( format.list ) {
			format.list.start = number.value;
			if ( ! number.plain ) {
				this.losses.add( 'list-numbering', key, { example } );
			}
		}
		return true;
	}

	/**
	 * Reports a tracked format change that has no visible effect here.
	 * @param change
	 * @param now
	 * @param key
	 * @param prefix
	 */
	private hiddenFormat(
		change: XmlElement,
		now: XmlElement | undefined,
		key: string,
		prefix = ''
	) {
		const what = changedProperties(
			child( change, 'w:rPr' ) ?? child( change, 'w:pPr' ),
			now
		);
		const author = attr( change, 'w:author' );
		this.losses.add( 'format-change-not-shown', key, {
			detail: `${ prefix }${ what }${ author ? `, by ${ author }` : '' }`,
		} );
	}

	private readParagraphChange(
		pPr: XmlElement | undefined,
		paragraph: Paragraph,
		key: string
	) {
		const numPr = child( pPr, 'w:numPr' );
		const change = child( pPr, 'w:pPrChange' );
		if ( change ) {
			const before = this.styles.paragraph( child( change, 'w:pPr' ) );
			paragraph.formatChange = {
				change: this.newChange(
					this.revision( change, 'paragraph-format' )
				),
				before,
			};
			if ( sameParagraph( before, paragraph.format ) ) {
				this.hiddenFormat( change, pPr, key );
			}
		}
		// Older files mark new or changed numbering on its own.
		const inserted = child( numPr, 'w:ins' );
		const renumbered = child( numPr, 'w:numberingChange' );
		const numbering = inserted ?? renumbered;
		if ( numbering ) {
			const id = this.newChange(
				this.revision( numbering, 'numbering' )
			);
			const before = { ...paragraph.format };
			delete before.list;
			delete before.hiddenList;
			const isShown =
				inserted &&
				! paragraph.formatChange &&
				! sameParagraph( before, paragraph.format );
			if ( inserted ) {
				paragraph.formatChange ??= { change: id, before };
			}
			if ( ! isShown ) {
				this.losses.add( 'numbering-change', key, {
					who: new Map( [
						[ attr( numbering, 'w:author' ) || 'Unknown', 1 ],
					] ),
				} );
			}
		}
	}

	private reportParagraph(
		pPr: XmlElement | undefined,
		paragraph: Paragraph,
		key: string
	) {
		let appearance = false;
		for ( const item of childElements( pPr ) ) {
			if ( PARAGRAPH_APPEARANCE.has( item.tag ) ) {
				appearance = true;
			} else if ( ! PARAGRAPH_KNOWN.has( item.tag ) ) {
				this.losses.add( 'unknown-element', key, {
					detail: item.name,
				} );
			} else if ( item.tag === 'w:pageBreakBefore' && onOff( item ) ) {
				this.losses.add( 'page-break-before', key );
			} else if ( item.tag === 'w:framePr' ) {
				this.losses.add( 'frame', key );
			} else if ( item.tag === 'w:bidi' && onOff( item ) ) {
				this.losses.add( 'text-direction', key );
			}
		}
		if ( appearance ) {
			this.losses.add( 'appearance', key );
		}
		if ( this.styles.isOtherHeading( pPr ) ) {
			this.losses.add( 'custom-heading', key, {
				example: this.styles.nameOf( pPr ),
			} );
		}
	}

	// Tables.

	/**
	 * Reads a table. Tables that touch are one table, as in Word and Google
	 * Docs.
	 *
	 * @param sources The tables, and any marks between them.
	 * @param key
	 * @param story
	 */
	private readTable(
		sources: Array< { node: XmlElement; key: string } >,
		key: string,
		story: Story
	): Table {
		const table: Table = { type: 'table', key, rows: [] };
		const formatNodes: XmlElement[] = [];
		const gridChanges: XmlElement[] = [];
		const parts: Array< { rows: SourceRow[]; node: XmlElement } > = [];
		/** Tracked changes that alter spans, merges or gaps. */
		const layoutNodes = new Set< XmlElement >();
		let previousRow = new Map< string, string >();
		story.adjacent = new Map();

		const readRows = ( node: XmlElement, tableKey: string ) => {
			const rows: SourceRow[] = [];
			let rowCount = 0;
			this.walk( node, story, ( rowNode ) => {
				if ( rowNode.tag !== 'w:tr' ) {
					if ( ! this.marker( rowNode, story ) ) {
						this.losses.add( 'unknown-element', tableKey, {
							detail: rowNode.name,
						} );
					}
					return;
				}
				const rowKey = `${ tableKey }/r${ rowCount++ }`;
				this.index.nodes.set( rowKey, rowNode );
				const trPr = child( rowNode, 'w:trPr' );
				formatNodes.push(
					...childElements( trPr, 'w:trPrChange' ),
					...childElements(
						child( rowNode, 'w:tblPrEx' ),
						'w:tblPrExChange'
					)
				);
				// Rows directly after each other share one change.
				const revisions = childElements( trPr )
					.filter(
						( item ) => item.tag === 'w:ins' || item.tag === 'w:del'
					)
					.map( ( item ) =>
						this.revision(
							item,
							item.tag === 'w:ins' ? 'row-insert' : 'row-delete'
						)
					)
					.sort(
						( a, b ) =>
							Number( isRemoval( a ) ) - Number( isRemoval( b ) )
					);
				story.adjacent = previousRow;
				const changes = this.track( story, revisions );
				previousRow = story.adjacent;
				story.adjacent = new Map();

				const raw: SourceRow = {
					key: rowKey,
					header: onOff( child( trPr, 'w:tblHeader' ) ) ?? false,
					changes,
					node: rowNode,
					cells: [],
					now: rowGaps( trPr ),
					before: rowGaps( trPr ),
				};
				const rowChange = child( trPr, 'w:trPrChange' );
				if ( rowChange ) {
					raw.before = rowGaps( child( rowChange, 'w:trPr' ) );
					if ( ! same( raw.now, raw.before ) ) {
						layoutNodes.add( rowChange );
					}
				}
				rows.push( raw );
				let cellCount = 0;
				this.walk( rowNode, story, ( cellNode ) => {
					if ( cellNode.tag !== 'w:tc' ) {
						if ( ! this.marker( cellNode, story ) ) {
							this.losses.add( 'unknown-element', rowKey, {
								detail: cellNode.name,
							} );
						}
						return;
					}
					const cellKey = `${ rowKey }/c${ cellCount++ }`;
					this.index.nodes.set( cellKey, cellNode );
					const tcPr = child( cellNode, 'w:tcPr' );
					appendAll(
						formatNodes,
						childElements( tcPr, 'w:tcPrChange' )
					);
					const blocks = this.readBlocks( cellNode, cellKey, story );
					story.adjacent = new Map();

					const cell: SourceCell = {
						key: cellKey,
						blocks,
						align: commonAlign( blocks ),
						now: cellLayout( tcPr ),
						before: cellLayout( tcPr ),
					};
					raw.cells.push( cell );
					const cellChange = child( tcPr, 'w:tcPrChange' );
					if ( cellChange ) {
						cell.before = cellLayout(
							child( cellChange, 'w:tcPr' )
						);
					}
					const change = childElements( tcPr ).find( ( item ) =>
						/^w:cell(?:Ins|Del|Merge)$/.test( item.tag )
					);
					if ( change ) {
						const kinds: Record< string, ChangeKind > = {
							'w:cellIns': 'cell-insert',
							'w:cellDel': 'cell-delete',
							'w:cellMerge': 'cell-merge',
						};
						cell.change = this.newChange(
							this.revision( change, kinds[ change.tag ] )
						);
						const vertical = {
							now: attr( change, 'w:vMerge' ),
							before: attr( change, 'w:vMergeOrig' ),
						};
						if ( vertical.now && ! child( tcPr, 'w:vMerge' ) ) {
							cell.now.vertical = mergeKind( vertical.now );
						}
						if ( vertical.now || vertical.before ) {
							cell.before.vertical = mergeKind( vertical.before );
						}
					}
					if (
						( cellChange || change ) &&
						! same( cell.now, cell.before )
					) {
						layoutNodes.add( cellChange ?? change! );
					}
				} );
			} );
			return rows;
		};
		for ( const { node, key: tableKey } of sources ) {
			if ( node.tag !== 'w:tbl' ) {
				this.marker( node, story );
				continue;
			}
			const grid = child( node, 'w:tblGrid' );
			const tblPr = child( node, 'w:tblPr' );
			appendAll( formatNodes, childElements( tblPr, 'w:tblPrChange' ) );
			appendAll( gridChanges, childElements( grid, 'w:tblGridChange' ) );
			if ( tblPr ) {
				this.losses.add( 'appearance', tableKey );
			}
			parts.push( { node, rows: readRows( node, tableKey ) } );
		}
		if ( parts.length > 1 ) {
			alignColumns( parts, 'now' );
			alignColumns( parts, 'before' );
		}
		const rows = parts.flatMap( ( part ) => part.rows );
		for ( const row of rows ) {
			const movedBy = this.movesHolding( row );
			if ( movedBy.length ) {
				row.movedBy = movedBy;
				this.losses.add( 'moved-row', row.key );
			}
		}
		table.rows = arrange( rows, 'now' );
		for ( const row of rows ) {
			if ( row.now.before || row.now.after ) {
				this.losses.add( 'table-layout', row.key );
			}
			const shown = table.rows[ rows.indexOf( row ) ].cells;
			for ( const cell of row.cells ) {
				if ( ! shown.some( ( { key: name } ) => name === cell.key ) ) {
					if ( cell.blocks.some( hasContent ) ) {
						this.losses.add( 'merged-cell-text', cell.key );
					}
					if ( cell.change ) {
						this.losses.add( 'table-format-change', cell.key );
					}
				}
			}
		}

		// A change of the column widths has no author. It goes with the others.
		appendAll( formatNodes, gridChanges );
		const seen = new Map< string, string >();
		for ( const item of formatNodes ) {
			const revision = this.revision( item, 'table-format' );
			const signature = `${ revision.author }\n${ revision.date }`;
			const known =
				item.tag === 'w:tblGridChange' && seen.size
					? [ ...seen.values() ][ 0 ]
					: seen.get( signature );
			if ( known ) {
				this.fold( known, revision );
				continue;
			}
			const id = this.newChange( revision );
			seen.set( signature, id );
			this.losses.add( 'table-format-change', key );
		}
		if ( seen.size ) {
			// The change that is easiest to see stands for all of them.
			const [ first ] = layoutNodes;
			const main = [ ...seen.values() ].find(
				( id ) =>
					! first ||
					this.index.changeNodes.get( id )!.includes( first )
			);
			const change = main ?? [ ...seen.values() ][ 0 ];
			table.formatChange = { change };
			if ( layoutNodes.size ) {
				const before = arrange( rows, 'before' );
				// Some programs record the earlier layout of a few cells only.
				// It would leave a table with a ragged edge.
				if ( isEven( before ) || ! isEven( table.rows ) ) {
					table.formatChange.before = before;
				}
			}
			for ( const id of seen.values() ) {
				if ( id !== change ) {
					const { author, date } = this.changes[ id ];
					this.losses.add( 'table-format-authors', key, {
						who: new Map( [
							[
								`${ author || 'Unknown' }${
									date ? `, ${ date.slice( 0, 10 ) }` : ''
								}`,
								1,
							],
						] ),
					} );
				}
			}
		}
		story.adjacent = new Map();
		return table;
	}

	/**
	 * The moves that together hold everything in a row without a mark of its
	 * own. Only moves with range markers, which have a name, take the row
	 * along, as in LibreOffice.
	 *
	 * @param row
	 */
	private movesHolding( row: SourceRow ): string[] {
		if ( row.changes.length || ! isAllMoved( row.node ) ) {
			return [];
		}
		const found = new Set< string >();
		const kinds = new Set< ChangeKind >();
		const isHeld = ( blocks: DocBlock[] ): boolean =>
			blocks.every( ( block ) => {
				if ( block.type === 'opaque' ) {
					return false;
				}
				if ( block.type === 'table' ) {
					return block.rows.every( ( { cells } ) =>
						cells.every( ( cell ) => isHeld( cell.blocks ) )
					);
				}
				return block.inlines.every( ( { changes } ) => {
					const moves = changes.filter(
						( id ) => this.changes[ id ].moveName !== undefined
					);
					for ( const id of moves ) {
						found.add( id );
						kinds.add( this.changes[ id ].kind );
					}
					return moves.length > 0;
				} );
			} );
		return row.cells.every( ( cell ) => isHeld( cell.blocks ) ) &&
			kinds.size === 1
			? [ ...found ]
			: [];
	}

	// Inline content.

	private inlines( container: XmlElement, state: ParagraphState ) {
		for ( const node of childElements( container ) ) {
			this.inline( node, state );
		}
	}

	private inline( node: XmlElement, state: ParagraphState ) {
		const { story, paragraph } = state;
		const { key } = paragraph;
		switch ( node.tag ) {
			case 'w:r':
				this.run( node, state );
				return;
			case 'w:ins':
			case 'w:del':
			case 'w:moveFrom':
			case 'w:moveTo': {
				const revision = this.revision(
					node,
					REVISION_KINDS[ node.tag ],
					story
				);
				story.revisions.push( revision );
				this.inlines( node, state );
				story.revisions.pop();
				this.closeRevision( story, revision, key );
				return;
			}
			case 'w:hyperlink':
				story.links.push( this.linkOf( node, story, key ) );
				this.inlines( node, state );
				story.links.pop();
				return;
			case 'w:fldSimple': {
				const field: Field = {
					inResult: true,
					code: attr( node, 'w:instr' ) ?? '',
					deletedCode: '',
					shown: false,
					begin: node,
					revisions: [],
				};
				this.startResult( field, key );
				story.fields.push( field );
				this.inlines( node, state );
				story.fields.pop();
				this.reportField( field, state );
				return;
			}
			case 'w:sdt':
				this.losses.add( 'content-control', key );
				for ( const content of childElements( node, 'w:sdtContent' ) ) {
					this.inlines( content, state );
				}
				return;
			case 'w:smartTag':
			case 'w:customXml':
				this.losses.add( 'custom-xml-markup', key );
				this.inlines( node, state );
				return;
			case 'w:bdo':
			case 'w:dir':
				this.losses.add( 'text-direction', key );
				this.inlines( node, state );
				return;
			case 'mc:AlternateContent': {
				const branch = this.branch( node, key );
				if ( branch ) {
					this.inlines( branch, state );
				}
				return;
			}
			case 'm:oMath':
			case 'm:oMathPara':
				this.losses.add( 'equation', key );
				this.reportHiddenRevisions( node, key, 'equations' );
				this.emit( state, undefined, {
					type: 'opaque',
					element: node.tag,
					label: mathText( node ),
				} );
				return;
			case 'w:subDoc':
				this.losses.add( 'subdocument', key );
				this.emit( state, undefined, {
					type: 'opaque',
					element: node.tag,
					label: '[Linked document]',
				} );
				return;
			case 'w:p':
			case 'w:tbl':
				// Not allowed here, but its text must not vanish.
				this.losses.add( 'unknown-element', key, {
					detail: `${ node.name } inside a paragraph`,
				} );
				this.inlines( node, state );
				return;
		}
		if ( this.marker( node, story, key ) ) {
			return;
		}
		this.losses.add( 'unknown-element', key, { detail: node.name } );
		this.inlines( node, state );
	}

	private linkOf(
		node: XmlElement,
		story: Story,
		key: string
	): string | undefined {
		const relationship = story.relationships.get(
			attr( node, 'r:id' ) ?? ''
		);
		const anchor = attr( node, 'w:anchor' );
		if ( relationship?.external && relationship.target ) {
			return withAnchor(
				relationship.target,
				anchor ?? attr( node, 'w:docLocation' )
			);
		}
		this.losses.add( 'internal-link', key );
		return undefined;
	}

	private currentLink( story: Story ): string | undefined {
		for ( let i = story.fields.length - 1; i >= 0; i-- ) {
			if ( story.fields[ i ].href !== undefined ) {
				return story.fields[ i ].href;
			}
		}
		for ( let i = story.links.length - 1; i >= 0; i-- ) {
			if ( story.links[ i ] !== undefined ) {
				return story.links[ i ];
			}
		}
		return undefined;
	}

	private run( node: XmlElement, state: ParagraphState ) {
		const { story } = state;
		const rPr = child( node, 'w:rPr' );
		// Revisions written as run properties, as in equations.
		const own: Revision[] = [];
		for ( const item of childElements( rPr ) ) {
			if ( REVISION_KINDS[ item.tag ] ) {
				own.push(
					this.revision( item, REVISION_KINDS[ item.tag ], story )
				);
			}
		}
		appendAll( story.revisions, own );
		this.runContent( node, rPr, state );
		story.revisions.length -= own.length;
	}

	private runContent(
		node: XmlElement,
		rPr: XmlElement | undefined,
		state: ParagraphState
	) {
		const { story, paragraph } = state;
		const { key } = paragraph;
		for ( const item of childElements( node ) ) {
			switch ( item.tag ) {
				case 'w:t':
				case 'w:delText':
					this.text( state, rPr, this.fontText( item, rPr, key ) );
					break;
				case 'w:tab':
				case 'w:ptab':
					this.emit( state, rPr, { type: 'tab' } );
					break;
				case 'w:cr':
					this.emit( state, rPr, { type: 'break', kind: 'line' } );
					break;
				case 'w:br': {
					const type = attr( item, 'w:type' );
					this.emit( state, rPr, {
						type: 'break',
						kind:
							type === 'page' || type === 'column'
								? type
								: 'line',
					} );
					break;
				}
				case 'w:noBreakHyphen':
					this.text( state, rPr, '\u2011' );
					break;
				case 'w:softHyphen':
					this.text( state, rPr, '\u00ad' );
					break;
				case 'w:sym': {
					const symbol = symbolText(
						attr( item, 'w:font' ),
						attr( item, 'w:char' )
					);
					this.losses.add(
						symbol ? 'symbol' : 'symbol-missing',
						key
					);
					this.text( state, rPr, symbol );
					break;
				}
				case 'w:footnoteReference':
				case 'w:endnoteReference':
					this.noteReference( item, state, rPr );
					break;
				case 'w:commentReference':
					this.commentReference( item, state );
					break;
				case 'w:fldChar':
					this.fieldChar( item, state, rPr );
					break;
				case 'w:instrText':
				case 'w:delInstrText': {
					const field = story.fields[ story.fields.length - 1 ];
					if ( field && ! field.inResult ) {
						if (
							item.tag === 'w:delInstrText' ||
							story.revisions.some( isRemoval )
						) {
							field.deletedCode += textContent( item );
						} else {
							field.code += textContent( item );
						}
					}
					break;
				}
				case 'w:drawing':
				case 'w:pict':
				case 'w:object':
					this.drawing( item, state, rPr );
					break;
				case 'w:ruby':
					this.losses.add( 'ruby', key );
					this.inlines( child( item, 'w:rubyBase' ) ?? item, state );
					break;
				case 'mc:AlternateContent': {
					const branch = this.branch( item, key );
					if ( branch ) {
						this.runContent( branch, rPr, state );
					}
					break;
				}
				case 'w:pgNum':
				case 'w:dayShort':
				case 'w:monthShort':
				case 'w:yearShort':
				case 'w:dayLong':
				case 'w:monthLong':
				case 'w:yearLong':
					this.losses.add( 'field-without-result', key );
					break;
				case 'w:contentPart':
				case 'w14:contentPart':
					this.losses.add( 'ink', key );
					break;
				default:
					if ( ! this.marker( item, story, key ) ) {
						this.losses.add( 'unknown-element', key, {
							detail: item.name,
						} );
						this.runContent( item, rPr, state );
					}
			}
		}
	}

	private text(
		state: ParagraphState,
		rPr: XmlElement | undefined,
		text: string
	) {
		if ( text ) {
			this.emit( state, rPr, { type: 'text', text } );
		}
	}

	/**
	 * Text of a `w:t`, with characters of symbol fonts made readable.
	 * @param node
	 * @param rPr
	 * @param key
	 */
	private fontText(
		node: XmlElement,
		rPr: XmlElement | undefined,
		key: string
	): string {
		const text = runText( node );
		const fonts = child( rPr, 'w:rFonts' );
		const shown = symbolFontText(
			attr( fonts, 'w:ascii' ) ?? attr( fonts, 'w:hAnsi' ) ?? '',
			text
		);
		if ( shown !== text ) {
			this.losses.add( 'symbol', key );
		}
		return shown;
	}

	/**
	 * Adds one piece of content with the formatting and revisions in force.
	 * @param state
	 * @param rPr
	 * @param content
	 */
	private emit(
		state: ParagraphState,
		rPr: XmlElement | undefined,
		content: Content
	) {
		const { story, paragraph } = state;
		const { key } = paragraph;
		if ( story.fields.some( ( field ) => ! field.inResult ) ) {
			if ( content.type !== 'text' || content.text.trim() ) {
				this.losses.add( 'field-code-text', key );
			}
			return;
		}
		if ( story.fields.some( ( field ) => field.silent ) ) {
			return;
		}
		for ( const field of story.fields ) {
			field.shown = true;
		}
		const href = this.currentLink( story );
		const { format, hidden, capitals } = this.styles.text(
			rPr,
			paragraph.format,
			href
		);
		if ( capitals && content.type === 'text' ) {
			const text = toCapitals(
				content.text,
				attr( child( rPr, 'w:lang' ), 'w:val' )
			);
			if ( text !== content.text ) {
				content = { type: 'text', text };
				this.losses.add( 'capitals', key );
			}
		}
		if ( hidden ) {
			this.losses.add( 'hidden-text', key );
			return;
		}
		if ( content.type === 'footnote' ) {
			delete format.superscript;
		}
		const change = child( rPr, 'w:rPrChange' );
		const revisions = [ ...story.revisions ];
		for ( const { revisions: outer } of story.fields ) {
			for ( const revision of outer ) {
				if (
					! revisions.some( ( { kind } ) => kind === revision.kind )
				) {
					revisions.push( revision );
				}
			}
		}
		revisions.sort(
			( a, b ) => Number( isRemoval( a ) ) - Number( isRemoval( b ) )
		);
		let before: TextFormat | undefined;
		if ( change ) {
			before = this.styles.text(
				child( change, 'w:rPr' ),
				paragraph.format,
				href
			).format;
			if ( content.type === 'footnote' ) {
				delete before.superscript;
			}
			const revision = this.revision( change, 'format' );
			revision.extra = delta( before, format );
			revisions.push( revision );
			// One run has one change, however many pieces it holds.
			revision.id = this.formatIds.get( change );
			if ( ! revision.extra && revision.id === undefined ) {
				this.hiddenFormat( change, rPr, key );
			}
		}
		const ids = this.track( story, revisions );
		const inline = {
			...content,
			changes: change ? ids.slice( 0, -1 ) : ids,
			format,
			comments: [ ...story.comments ],
		} as Inline;
		if ( change && before ) {
			const id = ids[ ids.length - 1 ];
			this.formatIds.set( change, id );
			inline.formatChange = { change: id, before };
		}
		this.reportRun( rPr, key );
		append( paragraph.inlines, inline );
	}

	private formatIds = new Map< XmlElement, string >();
	private reported = new Set< XmlElement >();

	private reportRun( rPr: XmlElement | undefined, key: string ) {
		if ( ! rPr || this.reported.has( rPr ) ) {
			return;
		}
		this.reported.add( rPr );
		let appearance = false;
		for ( const item of childElements( rPr ) ) {
			if ( RUN_APPEARANCE.has( item.tag ) ) {
				appearance = true;
			} else if ( RUN_TEXT_EFFECTS.has( item.tag ) ) {
				this.losses.add( 'text-effects', key );
			} else if (
				! RUN_KNOWN.has( item.tag ) &&
				! item.tag.startsWith( 'w14:' )
			) {
				this.losses.add( 'unknown-element', key, {
					detail: item.name,
				} );
			}
		}
		if ( appearance ) {
			this.losses.add( 'appearance', key );
		}
	}

	// Fields.

	private fieldChar(
		node: XmlElement,
		state: ParagraphState,
		rPr: XmlElement | undefined
	) {
		const { story, paragraph } = state;
		if ( story.unbalanced.has( node ) ) {
			return;
		}
		const type = attr( node, 'w:fldCharType' );
		if ( type === 'begin' ) {
			const kinds = revisionTags( story.fieldEnds.get( node ) );
			const revisions = story.revisions.filter( ( revision ) =>
				kinds.has( revision.node.tag )
			);
			revisions.forEach( ( revision ) => {
				revision.deferred = revision.id === undefined;
			} );
			story.fields.push( {
				inResult: false,
				code: '',
				deletedCode: '',
				shown: false,
				begin: node,
				revisions,
			} );
			return;
		}
		const field = story.fields[ story.fields.length - 1 ];
		if ( ! field ) {
			return;
		}
		if ( type === 'separate' ) {
			field.inResult = true;
			this.startResult( field, paragraph.key );
		} else if ( type === 'end' ) {
			this.reportField( field, state, rPr );
			story.fields.pop();
			for ( const revision of field.revisions ) {
				revision.deferred = false;
				if ( ! story.revisions.includes( revision ) ) {
					this.closeRevision( story, revision, paragraph.key );
				}
			}
		}
	}

	private startResult( field: Field, key: string ) {
		const code = field.code.trim() || field.deletedCode;
		const { name, target, anchor } = parseFieldCode( code );
		// Word keeps the value of these fields but never displays it.
		field.silent = name === 'SET' || name === 'ASK';
		if ( name === 'HYPERLINK' ) {
			if ( target ) {
				field.href = withAnchor( target, anchor );
			} else {
				this.losses.add( 'internal-link', key );
			}
		}
	}

	private reportField(
		field: Field,
		state: ParagraphState,
		rPr?: XmlElement
	) {
		const { key } = state.paragraph;
		const { name } = parseFieldCode(
			field.code.trim() || field.deletedCode
		);
		if ( name === 'HYPERLINK' ) {
			return;
		}
		if ( name === 'FORMCHECKBOX' && ! field.shown ) {
			const box = child( child( field.begin, 'w:ffData' ), 'w:checkBox' );
			const checked =
				onOff( child( box, 'w:checked' ) ) ??
				onOff( child( box, 'w:default' ) );
			this.losses.add( 'checkbox', key );
			field.inResult = true;
			this.emit( state, rPr, {
				type: 'opaque',
				element: 'w:checkBox',
				label: checked ? '☒' : '☐',
			} );
		} else if ( /^(?:XE|TC|TA|RD|PRIVATE)$/.test( name ) ) {
			this.losses.add( 'index-entry', key );
		} else if ( field.shown ) {
			this.losses.add( 'field', key );
		} else if (
			! state.story.fields.some( ( f ) => f !== field && ! f.inResult )
		) {
			this.losses.add( 'field-without-result', key );
		}
	}

	// Notes and comments.

	private noteReference(
		node: XmlElement,
		state: ParagraphState,
		rPr: XmlElement | undefined
	) {
		const noteType =
			node.tag === 'w:footnoteReference' ? 'footnote' : 'endnote';
		const id = this.idOf( node );
		this.emit( state, rPr, { type: 'footnote', noteId: id, noteType } );
		if (
			! this.noteOrder.some(
				( note ) => note.id === id && note.noteType === noteType
			)
		) {
			this.noteOrder.push( { id, noteType } );
		}
	}

	private readNotes(): FootnoteBody[] {
		const result: FootnoteBody[] = [];
		this.styles.restartLists();
		for ( const noteType of [ 'footnote', 'endnote' ] as const ) {
			const part = this.index.partOf[ `${ noteType }s` ];
			const nodes = new Map< string, XmlElement >();
			for ( const node of childElements(
				this.rootOf( `${ noteType }s` ),
				`w:${ noteType }`
			) ) {
				const type = attr( node, 'w:type' );
				if ( type === undefined || type === 'normal' ) {
					nodes.set( this.idOf( node ), node );
				}
			}
			const relationships = part
				? this.relationshipsOf( part )
				: new Map();
			const used = new Set< string >();
			for ( const reference of this.noteOrder ) {
				if ( reference.noteType !== noteType ) {
					continue;
				}
				used.add( reference.id );
				const imported = this.importedNotes.find(
					( note ) =>
						note.id === reference.id && note.noteType === noteType
				);
				if ( imported ) {
					result.push( imported );
					continue;
				}
				const key = `${ noteType }/${ reference.id }`;
				const node = nodes.get( reference.id );
				if ( ! node ) {
					this.losses.add( 'footnote-missing', key, {
						severity: 'lost',
					} );
					continue;
				}
				this.index.nodes.set( key, node );
				const story = this.newStory( node, relationships );
				result.push( {
					id: reference.id,
					noteType,
					blocks: this.readBlocks( node, key, story ),
				} );
				this.finishStory( story );
				if ( noteType === 'endnote' ) {
					this.losses.add( 'endnotes', key );
				}
			}
			for ( const [ id, node ] of nodes ) {
				if ( ! used.has( id ) && textContent( node ).trim() ) {
					this.losses.add(
						'footnote-unused',
						`${ noteType }/${ id }`,
						{ example: beginning( plainText( node ) ) }
					);
					this.reportHiddenRevisions(
						node,
						`${ noteType }/${ id }`,
						'unused footnotes'
					);
				}
			}
		}
		// The order of the text, footnotes and endnotes mixed.
		const position = ( note: FootnoteBody ) =>
			this.noteOrder.findIndex(
				( item ) =>
					item.id === note.id && item.noteType === note.noteType
			);
		return result.sort( ( a, b ) => position( a ) - position( b ) );
	}

	private readComments() {
		const byParagraph = new Map< string, string >();
		for ( const node of childElements(
			this.rootOf( 'comments' ),
			'w:comment'
		) ) {
			const id = this.idOf( node );
			if ( this.comments.has( id ) ) {
				this.losses.add( 'unknown-element', undefined, {
					detail: 'two comments with the same number',
				} );
				continue;
			}
			const comment: DocxComment = {
				id,
				author: attr( node, 'w:author' ) ?? '',
				text: plainText( node ),
			};
			const initials = attr( node, 'w:initials' );
			const date = attr( node, 'w:date' );
			if ( initials !== undefined ) {
				comment.initials = initials;
			}
			if ( date !== undefined ) {
				comment.date = date;
			}
			this.comments.set( id, comment );
			this.index.commentNodes.set( id, node );
			for ( const item of descendants( node ) ) {
				if ( item.tag === 'w:p' ) {
					const paragraphId = attr( item, 'w14:paraId' );
					if ( paragraphId ) {
						byParagraph.set( paragraphId.toUpperCase(), id );
					}
				} else if ( REVISION_KINDS[ item.tag ] ) {
					this.losses.add( 'tracked-comment', `comment/${ id }` );
				} else if (
					/^w:(?:drawing|pict|object|tbl|b|i|u|strike|highlight|hyperlink)$/.test(
						item.tag
					)
				) {
					this.losses.add( 'comment-content', `comment/${ id }` );
				}
			}
		}
		this.readThreads( byParagraph );
	}

	/**
	 * Replies and resolved comments. Local names are enough here: the
	 * namespace of this part has changed between versions of Word.
	 *
	 * @param byParagraph Comment ids by the ids of their paragraphs.
	 */
	private readThreads( byParagraph: Map< string, string > ) {
		if ( ! this.comments.size ) {
			return;
		}
		const part = this.index.partOf.commentsExtended;
		const root = this.rootOf( 'commentsExtended' );
		const report = ( count?: number ) =>
			this.losses.add( 'comment-threads', part, {
				severity: 'lost',
				count,
			} );
		if ( ! root ) {
			if ( this.hasThreads ) {
				report();
			}
			return;
		}
		let unread = 0;
		for ( const node of childElements( root ) ) {
			if ( localName( node.name ) !== 'commentEx' ) {
				unread++;
				continue;
			}
			const value = ( name: string ) =>
				node.attributes.find(
					( item ) => localName( item.name ) === name
				)?.value;
			const find = ( name: string ) =>
				byParagraph.get( ( value( name ) ?? '' ).toUpperCase() );
			const id = find( 'paraId' );
			const comment =
				id === undefined ? undefined : this.comments.get( id );
			const parent = find( 'paraIdParent' );
			const isReply = value( 'paraIdParent' ) !== undefined;
			const isResolved = /^(?:1|true|on)$/i.test( value( 'done' ) ?? '' );
			if (
				( isReply && ( ! comment || parent === undefined ) ) ||
				( isResolved && ! comment )
			) {
				unread++;
			}
			if ( ! comment ) {
				continue;
			}
			if ( parent !== undefined && parent !== id ) {
				comment.parentId = parent;
			}
			if ( isResolved ) {
				comment.resolved = true;
			}
		}
		if ( unread ) {
			report( unread );
		}
	}

	private commentReference( node: XmlElement, state: ParagraphState ) {
		const id = this.idOf( node );
		const comment = this.comments.get( id );
		const { key } = state.paragraph;
		if ( ! comment ) {
			this.losses.add( 'comment-missing', key, { severity: 'lost' } );
			return;
		}
		// A comment on a point rather than a range.
		comment.startKey ??= key;
		if ( ! state.story.comments.has( id ) ) {
			comment.endKey ??= key;
		}
	}

	private finishComments() {
		for ( const comment of this.comments.values() ) {
			if ( comment.startKey ) {
				comment.endKey ??= comment.startKey;
				const { startKey, endKey } = comment;
				comment.startKey = this.joinedInto.get( startKey ) ?? startKey;
				comment.endKey = this.joinedInto.get( endKey ) ?? endKey;
			} else if ( comment.parentId === undefined ) {
				this.losses.add(
					'comment-unanchored',
					`comment/${ comment.id }`
				);
			}
		}
	}

	// Pictures.

	private drawing(
		node: XmlElement,
		state: ParagraphState,
		rPr: XmlElement | undefined
	) {
		const { story, paragraph } = state;
		const { key } = paragraph;
		const images: ImageRef[] = [];
		const boxes: XmlElement[] = [];
		let chart = '';
		let alt: string | undefined;
		let size: { widthPx?: number; heightPx?: number } = {};
		let line = false;

		const visit = ( item: XmlElement, box: typeof size ) => {
			switch ( item.tag ) {
				case 'w:txbxContent':
					boxes.push( item );
					return;
				case 'mc:AlternateContent': {
					const branch = this.branch( item, key );
					if ( branch ) {
						childElements( branch ).forEach( ( sub ) =>
							visit( sub, box )
						);
					}
					return;
				}
				case 'wp:anchor':
					this.losses.add( 'image-position', key );
					break;
				case 'wp:extent':
					size = {
						widthPx: emu( attr( item, 'cx' ) ),
						heightPx: emu( attr( item, 'cy' ) ),
					};
					return;
				case 'wp:docPr':
					alt = attr( item, 'descr' ) || attr( item, 'title' );
					return;
				case 'a:blip':
				case 'v:imagedata': {
					const image = this.image( item, story, key );
					if ( image ) {
						images.push( { ...image, ...box } );
					}
					return;
				}
				case 'c:chart':
					chart = 'chart';
					return;
				case 'dgm:relIds':
					chart = 'diagram';
					return;
				case 'v:shape':
				case 'v:rect': {
					alt ||= attr( item, 'alt' );
					line ||= /^(?:t|true|1)$/.test(
						attr( item, 'o:hr' ) ?? ''
					);
					box = cssSize( attr( item, 'style' ) );
					break;
				}
			}
			childElements( item ).forEach( ( sub ) => visit( sub, box ) );
		};
		visit( node, {} );

		if ( node.tag === 'w:object' ) {
			this.losses.add( 'embedded-object', key );
		}
		for ( const image of images ) {
			if ( images.length === 1 && size.widthPx ) {
				Object.assign( image, size );
			}
			if ( alt ) {
				image.alt = alt;
			}
			this.emit( state, rPr, { type: 'image', image } );
		}
		for ( const box of boxes ) {
			const text = plainText( box );
			this.losses.add( 'text-box', key, {
				example: beginning( text ),
			} );
			this.reportHiddenRevisions( box, key, 'text boxes' );
			for ( const item of descendants( box ) ) {
				if (
					/^(?:w:(?:tbl|drawing|pict|object)|m:oMath)$/.test(
						item.tag
					)
				) {
					this.losses.add( 'text-box-content', key );
					break;
				}
			}
			for ( const item of descendants( box ) ) {
				if ( item.tag === 'w:commentReference' ) {
					this.commentReference( item, state );
				}
			}
			this.emit( state, rPr, {
				type: 'opaque',
				element: 'w:txbxContent',
				label: text,
			} );
		}
		if ( images.length || boxes.length ) {
			return;
		}
		let code = 'drawing';
		let label = '[Drawing]';
		if ( chart === 'chart' ) {
			code = 'chart';
			label = '[Chart]';
		} else if ( chart === 'diagram' ) {
			code = 'diagram';
			label = '[Diagram]';
		} else if ( line ) {
			code = 'horizontal-line';
			label = '';
		} else if ( node.tag === 'w:object' ) {
			code = 'embedded-object';
			label = '[Object]';
		} else if ( node.tag === 'w:pict' && ! childElements( node ).length ) {
			return;
		}
		if ( node.tag !== 'w:object' ) {
			this.losses.add( code, key );
		}
		this.emit( state, rPr, {
			type: 'opaque',
			element: code,
			label:
				alt && label ? `${ label.slice( 0, -1 ) }: ${ alt }]` : label,
		} );
	}

	private image(
		node: XmlElement,
		story: Story,
		key: string
	): ImageRef | undefined {
		const id = attr( node, 'r:embed' ) || attr( node, 'r:id' ) || undefined;
		const link = attr( node, 'r:link' );
		const relationship =
			story.relationships.get( id ?? '' ) ??
			story.relationships.get( link ?? '' );
		if ( relationship?.external ) {
			return { externalUrl: relationship.target };
		}
		const part =
			relationship && this.package.resolve( relationship.target );
		if ( ! part ) {
			if ( id !== undefined || link !== undefined ) {
				this.losses.add( 'image-missing', key, { severity: 'lost' } );
			}
			return undefined;
		}
		const contentType = this.package.contentType( part );
		const name = this.scope ? `${ this.scope }/${ part }` : part;
		this.media[ name ] ??= {
			part: name,
			contentType,
			bytes: this.package.get( part )!,
		};
		return { part: name, contentType };
	}
}

type Content =
	| { type: 'text'; text: string }
	| { type: 'break'; kind: 'line' | 'page' | 'column' }
	| { type: 'tab' }
	| { type: 'image'; image: ImageRef }
	| { type: 'footnote'; noteId: string; noteType: 'footnote' | 'endnote' }
	| { type: 'opaque'; label: string; element: string };

type CellMerge = 'start' | 'continue' | undefined;

interface CellLayout {
	span: number;
	vertical: CellMerge;
	horizontal: CellMerge;
}

interface SourceCell {
	key: string;
	blocks: DocBlock[];
	align: TableCell[ 'align' ];
	change?: string;
	now: CellLayout;
	before: CellLayout;
}

interface SourceRow {
	key: string;
	node: XmlElement;
	movedBy?: string[];
	header: boolean;
	changes: string[];
	cells: SourceCell[];
	now: { before: number; after: number };
	before: { before: number; after: number };
}

function rowGaps( trPr: XmlElement | undefined ): SourceRow[ 'now' ] {
	const size = ( name: string ) =>
		Math.max( 0, Math.min( integer( child( trPr, name ) ) ?? 0, 1000 ) );
	return { before: size( 'w:gridBefore' ), after: size( 'w:gridAfter' ) };
}

function mergeKind( value: string | undefined ): CellMerge {
	if ( value === 'restart' || value === 'rest' ) {
		return 'start';
	}
	return value === undefined ? undefined : 'continue';
}

function cellLayout( tcPr: XmlElement | undefined ): CellLayout {
	const merge = ( name: string ) => {
		const node = child( tcPr, name );
		return node && mergeKind( attr( node, 'w:val' ) ?? 'continue' );
	};
	return {
		span: Math.max(
			1,
			Math.min( integer( child( tcPr, 'w:gridSpan' ) ) ?? 1, 1000 )
		),
		vertical: merge( 'w:vMerge' ),
		horizontal: merge( 'w:hMerge' ),
	};
}

/** Marks between two tables that do not keep them apart. */
const BETWEEN_TABLES =
	/^w:(?:proofErr|bookmark(?:Start|End)|commentRange(?:Start|End)|perm(?:Start|End)|move(?:From|To)Range(?:Start|End))$/;

function lastTouching( nodes: XmlElement[], at: number ): number {
	let last = at;
	for ( let next = at + 1; next < nodes.length; next++ ) {
		if ( nodes[ next ].tag === 'w:tbl' ) {
			last = next;
		} else if ( ! BETWEEN_TABLES.test( nodes[ next ].tag ) ) {
			break;
		}
	}
	return last;
}

/**
 * Whether a paragraph has a hidden mark and runs on into the next one. Only
 * settings of the mark itself count, not those of a style.
 *
 * @param nodes
 * @param at
 */
function runsOnInto( nodes: XmlElement[], at: number ): boolean {
	const pPr = child( nodes[ at ], 'w:pPr' );
	if (
		! onOff( child( child( pPr, 'w:rPr' ), 'w:vanish' ) ) ||
		child( pPr, 'w:sectPr' )
	) {
		return false;
	}
	let next = at + 1;
	while ( nodes[ next ] && BETWEEN_TABLES.test( nodes[ next ].tag ) ) {
		next++;
	}
	return nodes[ next ]?.tag === 'w:p';
}

/**
 * Right edges of the columns of a table, in twentieths of a point.
 *
 * @param table
 * @param side
 */
function columnEdges( table: XmlElement, side: 'now' | 'before' ): number[] {
	const grid = child( table, 'w:tblGrid' );
	const earlier = child( child( grid, 'w:tblGridChange' ), 'w:tblGrid' );
	let edge = 0;
	return childElements(
		side === 'before' && earlier ? earlier : grid,
		'w:gridCol'
	).map(
		( column ) =>
			( edge += Math.max(
				0,
				parseInt( attr( column, 'w:w' ) ?? '', 10 ) || 0
			) )
	);
}

/**
 * Puts tables with different columns on one grid: a cell spans every column
 * that any of them has below it, as when Word joins them.
 *
 * @param parts
 * @param side
 */
function alignColumns(
	parts: Array< { rows: SourceRow[]; node: XmlElement } >,
	side: 'now' | 'before'
) {
	const grids = parts.map( ( { node } ) => columnEdges( node, side ) );
	const isKnown = parts.every( ( { rows }, index ) =>
		rows.every(
			( row ) =>
				row.cells.reduce(
					( sum, cell ) => sum + cell[ side ].span,
					row[ side ].before + row[ side ].after
				) <= grids[ index ].length
		)
	);
	if ( ! isKnown ) {
		return;
	}
	// Edges closer than half a point are the same line.
	const edges: number[] = [];
	for ( const edge of grids.flat().sort( ( a, b ) => a - b ) ) {
		if ( ! edges.length || edge - edges[ edges.length - 1 ] > 10 ) {
			edges.push( edge );
		}
	}
	parts.forEach( ( { rows }, index ) => {
		const grid = grids[ index ];
		// Column number in the common grid of an edge in this one.
		const place = ( column: number ) =>
			column
				? edges.findLastIndex(
						( edge ) => edge <= grid[ column - 1 ]
					) + 1
				: 0;
		for ( const row of rows ) {
			let column = 0;
			const widen = ( span: number ) => {
				const start = place( column );
				column += span;
				return place( column ) - start;
			};
			const before = widen( row[ side ].before );
			for ( const cell of row.cells ) {
				cell[ side ].span = Math.max( 1, widen( cell[ side ].span ) );
			}
			row[ side ] = { before, after: widen( row[ side ].after ) };
		}
	} );
}

/**
 * The rows of a table with its merged cells joined, in the layout before or
 * after the tracked changes to it.
 *
 * @param rows
 * @param side
 */
function arrange( rows: SourceRow[], side: 'now' | 'before' ): TableRow[] {
	// Cells that later rows may continue, by grid column.
	const open = new Map< number, TableCell >();
	const widthOf = ( row: SourceRow ) =>
		row.cells.reduce(
			( sum, cell ) => sum + cell[ side ].span,
			row[ side ].before
		);
	// A gap at the same side of every row is outside the table.
	const left = rows.reduce(
		( least, row ) => Math.min( least, row[ side ].before ),
		1000
	);
	const right = rows.reduce(
		( most, row ) => Math.max( most, widthOf( row ) ),
		0
	);
	return rows.map( ( row ) => {
		const cells: TableCell[] = [];
		let column = row[ side ].before;
		// Google Docs fills the gaps at the ends of a row, too.
		const fill = ( name: string, colSpan: number ) => {
			if ( colSpan > 0 ) {
				cells.push( {
					key: `${ row.key }/${ name }`,
					blocks: [],
					colSpan,
					rowSpan: 1,
				} );
			}
		};
		fill( 'before', column - left );
		let previous: TableCell | undefined;
		for ( const source of row.cells ) {
			const { span, vertical, horizontal } = source[ side ];
			const above = open.get( column );
			let merged: TableCell | undefined;
			if ( vertical === 'continue' && above?.colSpan === span ) {
				above.rowSpan++;
				merged = above;
			} else if ( horizontal === 'continue' && previous ) {
				previous.colSpan += span;
				merged = previous;
			}
			if ( merged ) {
				if ( source.change ) {
					merged.change ??= source.change;
				}
			} else {
				const { key, blocks, align, change } = source;
				const cell: TableCell = {
					key,
					blocks,
					colSpan: span,
					rowSpan: 1,
					...( align && { align } ),
					...( change && { change } ),
				};
				cells.push( cell );
				previous = cell;
				for ( let i = 0; i < span; i++ ) {
					open.delete( column + i );
				}
				if ( vertical ) {
					open.set( column, cell );
				}
			}
			column += span;
		}
		fill( 'after', Math.min( row[ side ].after, right - column ) );
		return {
			key: row.key,
			cells,
			header: row.header,
			changes: row.changes,
			...( row.movedBy && { movedBy: row.movedBy } ),
		};
	} );
}

function isEven( rows: TableRow[] ): boolean {
	const covered: number[] = [];
	const widths = rows.map( ( { cells }, at ) => {
		let width = covered[ at ] ?? 0;
		for ( const { colSpan, rowSpan } of cells ) {
			width += colSpan;
			for ( let i = 1; i < rowSpan; i++ ) {
				covered[ at + i ] = ( covered[ at + i ] ?? 0 ) + colSpan;
			}
		}
		return width;
	} );
	return widths.every( ( width ) => width === widths[ 0 ] );
}

function localName( name: string ): string {
	return name.slice( name.indexOf( ':' ) + 1 );
}

/**
 * Whether all runs are inside a move. Text that is not shown counts, too: it
 * must not go with the row.
 *
 * @param node
 */
function isAllMoved( node: XmlElement ): boolean {
	return childElements( node ).every( ( item ) => {
		switch ( item.tag ) {
			case 'w:moveFrom':
			case 'w:moveTo':
				return true;
			case 'w:r':
				return childElements( item ).every(
					( { tag } ) => tag === 'w:rPr'
				);
			case 'm:oMath':
			case 'm:oMathPara':
			case 'w:altChunk':
			case 'w:subDoc':
				return false;
		}
		return isAllMoved( item );
	} );
}

function isRemoval( revision: Pick< Change, 'kind' > ): boolean {
	return (
		revision.kind === 'delete' ||
		revision.kind === 'move-from' ||
		revision.kind === 'row-delete'
	);
}

function integer( element: XmlElement | undefined ): number | undefined {
	const number = parseInt( attr( element, 'w:val' ) ?? '', 10 );
	return Number.isFinite( number ) ? number : undefined;
}

function textContentOf( element: XmlElement | undefined ): string {
	return element ? textContent( element ) : '';
}

/**
 * Text of a `w:t`: outer spaces count only with `xml:space="preserve"`.
 * @param node
 */
function runText( node: XmlElement ): string {
	const text = textContent( node ).replace( /[\r\n]+/g, ' ' );
	for ( let at: XmlElement | undefined = node; at; at = at.parent ) {
		const space = attr( at, 'xml:space' );
		if ( space !== undefined ) {
			return space === 'preserve' ? text : trimSpace( text );
		}
	}
	return trimSpace( text );
}

function trimSpace( text: string ): string {
	return text.replace( /^[ \t]+|[ \t]+$/g, '' );
}

/**
 * Reading text of a container, revisions accepted and field codes left out.
 * @param container
 */
export function plainText( container: XmlElement ): string {
	const paragraphs: string[] = [];
	let text = '';
	let depth = 0;
	const fields: boolean[] = [];
	const visit = ( node: XmlElement ) => {
		switch ( node.tag ) {
			case 'w:del':
			case 'w:moveFrom':
			case 'w:pPr':
			case 'w:rPr':
			case 'w:instrText':
				return;
			case 'mc:AlternateContent':
				visit(
					child( node, 'mc:Fallback' ) ??
						child( node, 'mc:Choice' ) ??
						node
				);
				return;
			case 'w:fldChar': {
				const type = attr( node, 'w:fldCharType' );
				if ( type === 'begin' ) {
					fields.push( false );
				} else if ( type === 'separate' && fields.length ) {
					fields[ fields.length - 1 ] = true;
				} else if ( type === 'end' ) {
					fields.pop();
				}
				return;
			}
			case 'w:t':
				if ( ! fields.includes( false ) ) {
					text += runText( node );
				}
				return;
			case 'w:tab':
				text += '\t';
				return;
			case 'w:br':
			case 'w:cr':
				text += '\n';
				return;
			case 'w:noBreakHyphen':
				text += '\u2011';
				return;
			case 'w:sym':
				text += symbolText(
					attr( node, 'w:font' ),
					attr( node, 'w:char' )
				);
				return;
			case 'w:p':
				depth++;
				childElements( node ).forEach( visit );
				depth--;
				if ( ! depth ) {
					paragraphs.push( text );
					text = '';
				}
				return;
		}
		childElements( node ).forEach( visit );
	};
	childElements( container ).forEach( visit );
	if ( text ) {
		paragraphs.push( text );
	}
	return paragraphs.join( '\n' );
}

function beginning( text: string ): string {
	const line = text.replace( /\s+/g, ' ' ).trim();
	return line.length > 80 ? `${ line.slice( 0, 79 ).trimEnd() }…` : line;
}

/**
 * Capitals letter by letter, so positions in the text stay the same.
 *
 * @param text
 * @param language Set on the run itself: Google Docs ignores one that comes
 *                 from a style.
 */
function toCapitals( text: string, language = '' ): string {
	const isTurkic = /^(?:tr|az)(?:-|$)/i.test( language );
	return text.replace( /\p{Ll}/gu, ( letter ) => {
		const capital = isTurkic && letter === 'i' ? 'İ' : letter.toUpperCase();
		return capital.length === letter.length ? capital : letter;
	} );
}

/**
 * One-line plain text of an equation.
 * @param node
 */
export function mathText( node: XmlElement ): string {
	const inner = ( tag: string, element = node ) => {
		const part = child( element, tag );
		return part ? mathText( part ) : '';
	};
	const group = ( text: string ) =>
		/^[\p{L}\p{N}.]*$/u.test( text ) ? text : `(${ text })`;
	const property = ( tag: string ) =>
		attr( child( child( node, `${ node.tag }Pr` ), tag ), 'm:val' );
	switch ( node.tag ) {
		case 'm:t':
		case 'w:t':
			return textContent( node );
		case 'm:f':
			return `${ group( inner( 'm:num' ) ) }/${ group(
				inner( 'm:den' )
			) }`;
		case 'm:sSup':
			return `${ inner( 'm:e' ) }^${ group( inner( 'm:sup' ) ) }`;
		case 'm:sSub':
			return `${ inner( 'm:e' ) }_${ group( inner( 'm:sub' ) ) }`;
		case 'm:sSubSup':
			return `${ inner( 'm:e' ) }_${ group( inner( 'm:sub' ) ) }^${ group(
				inner( 'm:sup' )
			) }`;
		case 'm:rad': {
			const degree = inner( 'm:deg' );
			return `${ degree ? `${ degree }` : '' }√${ group(
				inner( 'm:e' )
			) }`;
		}
		case 'm:nary': {
			const sub = inner( 'm:sub' );
			const sup = inner( 'm:sup' );
			return `${ property( 'm:chr' ) ?? '∫' }${
				sub ? `_${ group( sub ) }` : ''
			}${ sup ? `^${ group( sup ) }` : '' } ${ inner( 'm:e' ) }`;
		}
		case 'm:d':
			return `${ property( 'm:begChr' ) ?? '(' }${ childElements(
				node,
				'm:e'
			)
				.map( mathText )
				.join( property( 'm:sepChr' ) ?? '|' ) }${
				property( 'm:endChr' ) ?? ')'
			}`;
		case 'm:mr':
			return childElements( node, 'm:e' ).map( mathText ).join( ', ' );
		case 'm:m':
		case 'm:eqArr':
			return childElements( node )
				.filter( ( item ) => ! item.tag.endsWith( 'Pr' ) )
				.map( mathText )
				.join( '; ' );
	}
	return childElements( node )
		.filter(
			( item ) =>
				! item.tag.endsWith( 'Pr' ) &&
				item.tag !== 'w:del' &&
				item.tag !== 'w:moveFrom'
		)
		.map( mathText )
		.join( '' );
}

/**
 * Pairs up field characters. Those without a partner are skipped later, so no
 * text gets swallowed.
 * @param root
 */
function matchFields( root: XmlElement ): {
	unbalanced: Set< XmlElement >;
	fieldEnds: Map< XmlElement, XmlElement >;
} {
	const unbalanced = new Set< XmlElement >();
	const fieldEnds = new Map< XmlElement, XmlElement >();
	const open: XmlElement[][] = [];
	for ( const node of descendants( root, 'w:fldChar' ) ) {
		const type = attr( node, 'w:fldCharType' );
		if ( type === 'begin' ) {
			open.push( [ node ] );
		} else if ( ! open.length ) {
			unbalanced.add( node );
		} else if ( type === 'end' ) {
			fieldEnds.set( open.pop()![ 0 ], node );
		} else {
			open[ open.length - 1 ].push( node );
		}
	}
	open.flat().forEach( ( node ) => unbalanced.add( node ) );
	return { unbalanced, fieldEnds };
}

/**
 * Names of the revision elements around this one.
 * @param node
 */
function revisionTags( node: XmlElement | undefined ): Set< string > {
	const tags = new Set< string >();
	for ( let at = node?.parent; at && at.tag !== 'w:p'; at = at.parent ) {
		if ( REVISION_KINDS[ at.tag ] ) {
			tags.add( at.tag );
		}
	}
	return tags;
}

export function parseFieldCode( code: string ): {
	name: string;
	target?: string;
	anchor?: string;
} {
	const tokens = [
		...code.matchAll( /"((?:\\.|[^"\\])*)"|\\([a-z@*#])|(\S+)/gi ),
	].map( ( [ , quoted, option, word ] ) => ( {
		option,
		text: quoted !== undefined ? quoted.replace( /\\(.)/g, '$1' ) : word,
	} ) );
	const name = ( tokens.shift()?.text ?? '' ).toUpperCase();
	let target: string | undefined;
	let anchor: string | undefined;
	for ( let i = 0; i < tokens.length; i++ ) {
		const { option, text } = tokens[ i ];
		if ( option === 'l' ) {
			anchor = tokens[ ++i ]?.text;
		} else if ( option === 'o' || option === 't' ) {
			i++;
		} else if ( ! option && target === undefined ) {
			target = text;
		}
	}
	return { name, target, anchor };
}

function withAnchor( target: string, anchor?: string ): string {
	return anchor && ! target.includes( '#' )
		? `${ target }#${ anchor.replace( /^#/, '' ) }`
		: target;
}

function emu( value: string | undefined ): number | undefined {
	const number = parseInt( value ?? '', 10 );
	return number > 0 ? Math.round( number / 9525 ) : undefined;
}

function cssSize( style: string | undefined ): {
	widthPx?: number;
	heightPx?: number;
} {
	const units: Record< string, number > = {
		pt: 4 / 3,
		in: 96,
		cm: 96 / 2.54,
		mm: 96 / 25.4,
		px: 1,
	};
	const read = ( name: string ) => {
		const match = new RegExp(
			`(?:^|;)\\s*${ name }:\\s*([\\d.]+)(pt|in|cm|mm|px)`,
			'i'
		).exec( style ?? '' );
		return match
			? Math.round(
					parseFloat( match[ 1 ] ) * units[ match[ 2 ].toLowerCase() ]
				)
			: undefined;
	};
	const widthPx = read( 'width' );
	const heightPx = read( 'height' );
	return widthPx && heightPx ? { widthPx, heightPx } : {};
}

/**
 * The names of the properties that differ, with their values.
 * @param before
 * @param after
 */
function delta( before: TextFormat, after: TextFormat ): string {
	const keys = new Set( [
		...Object.keys( before ),
		...Object.keys( after ),
	] );
	return [ ...keys ]
		.sort()
		.map( ( key ) => {
			const from = before[ key as keyof TextFormat ];
			const to = after[ key as keyof TextFormat ];
			return from === to ? '' : `${ key }:${ from ?? '' }>${ to ?? '' };`;
		} )
		.join( '' );
}

function sameParagraph( a: ParagraphFormat, b: ParagraphFormat ): boolean {
	return (
		a.heading === b.heading &&
		a.align === b.align &&
		!! a.quote === !! b.quote &&
		!! a.list === !! b.list &&
		a.list?.ordered === b.list?.ordered &&
		a.list?.level === b.list?.level
	);
}

function same( a: unknown, b: unknown ): boolean {
	if ( a === b ) {
		return true;
	}
	if ( ! a || ! b || typeof a !== 'object' || typeof b !== 'object' ) {
		return false;
	}
	const left = a as Record< string, unknown >;
	const right = b as Record< string, unknown >;
	const keys = Object.keys( left );
	return (
		keys.length === Object.keys( right ).length &&
		keys.every( ( key ) => same( left[ key ], right[ key ] ) )
	);
}

/**
 * Adds an inline, joining text that differs in nothing but the run.
 * @param inlines
 * @param inline
 */
function append( inlines: Inline[], inline: Inline ) {
	const last = inlines[ inlines.length - 1 ];
	if (
		last?.type === 'text' &&
		inline.type === 'text' &&
		same( last.changes, inline.changes ) &&
		same( last.comments, inline.comments ) &&
		same( last.format, inline.format ) &&
		same( last.formatChange, inline.formatChange )
	) {
		last.text += inline.text;
	} else {
		inlines.push( inline );
	}
}

function hasContent( block: DocBlock ): boolean {
	if ( block.type === 'paragraph' ) {
		return block.inlines.some(
			( inline ) => inline.type !== 'text' || inline.text.trim() !== ''
		);
	}
	return true;
}

function commonAlign( blocks: DocBlock[] ): TableCell[ 'align' ] {
	let align: string | undefined;
	for ( const block of blocks ) {
		if ( block.type !== 'paragraph' ) {
			return undefined;
		}
		if ( align !== undefined && align !== ( block.format.align ?? '' ) ) {
			return undefined;
		}
		align = block.format.align ?? '';
	}
	return align === 'center' || align === 'right' || align === 'left'
		? align
		: undefined;
}
