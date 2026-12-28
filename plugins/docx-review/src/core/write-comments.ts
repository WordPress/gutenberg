/**
 * Comments: the notes added, edited, resolved or deleted in WordPress go to
 * `comments.xml` and the parts Word keeps beside it.
 */
import { appendAll } from './append-all.ts';
import type { DocxDocument, NoteSpec } from './types.ts';
import type { SourceIndex } from './read.ts';
import {
	attr,
	childElements,
	descendants,
	escapeAttribute,
	escapeText,
	textContent,
} from './xml.ts';
import type { XmlElement } from './xml.ts';
import {
	appendTo,
	applySplices,
	rootOf,
	declareNamespace,
} from './write-package.ts';
import type { Splice, PackageWriter } from './write-package.ts';
import { NS } from './write-templates.ts';

const prefixOf = ( root: XmlElement ) =>
	root.name.slice( 0, root.name.indexOf( ':' ) + 1 );

/**
 * Author, initials and date of a note as Word writes them.
 * @param note
 * @param prefix
 */
export function authorAttributes( note: NoteSpec, prefix: string ): string {
	const author = note.word?.author || note.author || 'WordPress';
	// What the file had is written back to the letter.
	const date = note.word?.date ?? ( note.date && wordDate( note.date ) );
	return `${ prefix }author="${ escapeAttribute( author ) }"${
		date ? ` ${ prefix }date="${ escapeAttribute( date ) }"` : ''
	}`;
}

/**
 * Word dates have no fraction of a second.
 * @param date
 */
function wordDate( date: string ): string {
	return date.replace( /(T\d\d:\d\d:\d\d)\.\d+/, '$1' );
}

const runOf = ( text: string, p: string, properties = '' ) =>
	text
		? `<${ p }r>${ properties }<${ p }t xml:space="preserve">${ escapeText(
				text
			) }</${ p }t></${ p }r>`
		: '';

const sliceOf = ( element: XmlElement | undefined ) =>
	element ? element.src.slice( element.start, element.end ) : '';

const propertiesOf = ( element: XmlElement | undefined ) =>
	sliceOf(
		childElements( element ).find( ( { tag } ) => /^w:[pr]Pr$/.test( tag ) )
	);

const textsOf = ( paragraph: XmlElement ) => [
	...descendants( paragraph, 'w:t' ),
];

const lineOf = ( paragraph: XmlElement ) =>
	textsOf( paragraph ).map( textContent ).join( '' );

/**
 * Replaces what differs between the text of a paragraph and a new one.
 * @param paragraph
 * @param line
 * @param p         Prefix of the names.
 */
function editLine( paragraph: XmlElement, line: string, p: string ): Splice[] {
	const texts = textsOf( paragraph );
	if ( ! texts.length ) {
		if ( paragraph.innerEnd === paragraph.end ) {
			return [
				{
					start: paragraph.start,
					end: paragraph.end,
					text: `${ sliceOf( paragraph ).replace(
						/\s*\/>$/,
						'>'
					) }${ runOf( line, p ) }</${ paragraph.name }>`,
				},
			];
		}
		return [
			{
				start: paragraph.innerEnd,
				end: paragraph.innerEnd,
				text: runOf( line, p ),
			},
		];
	}
	const old = lineOf( paragraph );
	const least = Math.min( old.length, line.length );
	let from = 0;
	while ( from < least && old[ from ] === line[ from ] ) {
		from++;
	}
	// Not between the two halves of one character.
	if ( /[\uD800-\uDBFF]/.test( line[ from - 1 ] ?? '' ) ) {
		from--;
	}
	let tail = 0;
	while (
		tail < least - from &&
		old[ old.length - 1 - tail ] === line[ line.length - 1 - tail ]
	) {
		tail++;
	}
	if ( /[\uDC00-\uDFFF]/.test( line[ line.length - tail ] ?? '' ) ) {
		tail--;
	}
	const to = old.length - tail;
	let made: string | undefined = line.slice( from, line.length - tail );
	const splices: Splice[] = [];
	let at = 0;
	texts.forEach( ( item, i ) => {
		const text = textContent( item );
		const end = at + text.length;
		const isFirst =
			made !== undefined && ( from <= end || i === texts.length - 1 );
		if ( isFirst || ( from < end && to > at ) ) {
			const now =
				text.slice( 0, Math.max( 0, from - at ) ) +
				( isFirst ? made : '' ) +
				text.slice( Math.max( 0, to - at ) );
			made = isFirst ? undefined : made;
			splices.push( {
				start: item.start,
				end: item.end,
				text: `<${ p }t xml:space="preserve">${ escapeText(
					now
				) }</${ p }t>`,
			} );
		}
		at = end;
	} );
	return splices;
}

export class CommentWriter {
	/** Comment id of every note that is a comment, by note id. */
	readonly commentOf = new Map< number, string >();
	/** Notes that need a place in the text: new and not a reply. */
	readonly added: NoteSpec[] = [];
	readonly deleted = new Set< string >();
	private replies: NoteSpec[] = [];
	private kept: NoteSpec[] = [];
	private notes: NoteSpec[];
	private writer: PackageWriter;
	private doc: DocxDocument;
	private index: SourceIndex;

	constructor(
		writer: PackageWriter,
		doc: DocxDocument,
		index: SourceIndex,
		imported: NoteSpec[],
		notes: NoteSpec[],
		/** Whether text of an embedded file is written out, with its comments. */
		isWrittenOut: ( commentId: string ) => boolean = () => false
	) {
		this.writer = writer;
		this.doc = doc;
		this.index = index;
		this.notes = notes;
		let highest = -1;
		for ( const { id } of doc.comments ) {
			highest = Math.max( highest, Number( id ) || 0 );
		}
		const byId = new Map( notes.map( ( note ) => [ note.id, note ] ) );
		const present = new Set< string >();
		for ( const note of notes ) {
			if ( note.kind !== 'comment' ) {
				continue;
			}
			const known = note.word?.commentId;
			if (
				known !== undefined &&
				! present.has( known ) &&
				! isWrittenOut( known ) &&
				doc.comments.some( ( { id } ) => id === known )
			) {
				present.add( known );
				this.commentOf.set( note.id, known );
				if ( index.commentNodes.has( known ) ) {
					this.kept.push( note );
				}
				continue;
			}
			this.commentOf.set( note.id, String( ++highest ) );
			const parent = note.parent && byId.get( note.parent );
			// An answer to a suggestion is a comment on the suggested text.
			if ( parent && parent.kind === 'comment' ) {
				this.replies.push( note );
			} else {
				this.added.push( note );
			}
		}
		for ( const { word, kind } of imported ) {
			if (
				kind === 'comment' &&
				word.commentId !== undefined &&
				index.commentNodes.has( word.commentId ) &&
				! present.has( word.commentId )
			) {
				this.deleted.add( word.commentId );
			}
		}
	}

	startXml( id: string ): string {
		const p = this.writer.prefix;
		return `<${ p }commentRangeStart ${ p }id="${ id }"/>`;
	}

	endXml( id: string ): string {
		const p = this.writer.prefix;
		return `<${ p }commentRangeEnd ${ p }id="${ id }"/>${ this.referenceXml(
			id
		) }`;
	}

	private referenceXml( id: string ): string {
		const p = this.writer.prefix;
		return `<${ p }r><${ p }commentReference ${ p }id="${ id }"/></${ p }r>`;
	}

	/**
	 * The thread a reply belongs to: Word knows one level of replies.
	 * @param note
	 */
	private threadOf( note: NoteSpec ): string | undefined {
		let top = note;
		for (
			let parent = this.notes.find( ( { id } ) => id === note.parent );
			parent && parent.kind === 'comment';
			parent = this.notes.find( ( { id } ) => id === parent!.parent )
		) {
			top = parent;
			if ( top === note ) {
				break;
			}
		}
		return top === note ? undefined : this.commentOf.get( top.id );
	}

	/** Writes the comment parts. */
	writeParts(): void {
		const fresh = [ ...this.added, ...this.replies ];
		const textOf = ( id: string ) =>
			this.doc.comments.find( ( comment ) => comment.id === id );
		const edited = this.kept.filter(
			( note ) =>
				note.text !== textOf( this.commentOf.get( note.id )! )!.text
		);
		const toggled = this.kept.filter(
			( note ) =>
				!! note.resolved !==
				!! textOf( this.commentOf.get( note.id )! )!.resolved
		);
		if (
			! fresh.length &&
			! edited.length &&
			! toggled.length &&
			! this.deleted.size
		) {
			return;
		}
		const { writer } = this;
		const part = writer.ensure( 'comments' );
		let source = writer.text( part );
		const removedParagraphs = new Set< string >();

		// Edited and deleted comments.
		let root = rootOf( source );
		const p = prefixOf( root );
		const splices: Splice[] = [];
		for ( const node of childElements( root, 'w:comment' ) ) {
			const id = attr( node, 'w:id' )!;
			if ( this.deleted.has( id ) ) {
				for ( const paragraph of descendants( node, 'w:p' ) ) {
					const paraId = attr( paragraph, 'w14:paraId' );
					if ( paraId ) {
						removedParagraphs.add( paraId );
					}
				}
				splices.push( { start: node.start, end: node.end, text: '' } );
				continue;
			}
			const note = edited.find(
				( item ) => this.commentOf.get( item.id ) === id
			);
			if ( note ) {
				splices.push(
					...this.edits(
						node,
						textOf( id )!.text,
						note.text,
						source,
						p
					)
				);
			}
		}
		source = applySplices( source, splices );

		// New comments.
		if ( fresh.length ) {
			source = declareNamespace( source, 'w14', NS.w14 );
			source = appendTo(
				source,
				fresh
					.map( ( note ) => {
						const author =
							note.word?.author || note.author || 'WordPress';
						const initials =
							note.word?.initials ??
							author
								.split( /\s+/ )
								.map( ( word ) => [ ...word ][ 0 ] ?? '' )
								.join( '' );
						return `<${ p }comment ${ p }id="${ this.commentOf.get(
							note.id
						) }" ${ authorAttributes(
							note,
							p
						) } ${ p }initials="${ escapeAttribute(
							initials
						) }">${ this.body(
							note.text,
							p,
							this.freshParagraphId( source )
						) }</${ p }comment>`;
					} )
					.join( '' )
			);
		}

		// Threads and resolved comments need an id on the last paragraph.
		const states = [
			...fresh.map( ( note ) => ( {
				id: this.commentOf.get( note.id )!,
				parent: this.threadOf( note ),
				done: !! note.resolved,
			} ) ),
			...toggled.map( ( note ) => ( {
				id: this.commentOf.get( note.id )!,
				parent: undefined,
				done: !! note.resolved,
			} ) ),
		];
		const wanted = new Set(
			states.flatMap( ( { id, parent } ) =>
				parent ? [ id, parent ] : [ id ]
			)
		);
		if ( wanted.size ) {
			source = declareNamespace( source, 'w14', NS.w14 );
		}
		const paraIds = new Map< string, string >();
		root = rootOf( source );
		const idSplices: Splice[] = [];
		for ( const node of childElements( root, 'w:comment' ) ) {
			const id = attr( node, 'w:id' )!;
			if ( ! wanted.has( id ) ) {
				continue;
			}
			const last = childElements( node, 'w:p' ).pop();
			let paraId = attr( last, 'w14:paraId' );
			if ( last && ! paraId ) {
				paraId = this.freshParagraphId( source );
				const at = last.start + 1 + last.name.length;
				idSplices.push( {
					start: at,
					end: at,
					text: ` w14:paraId="${ paraId }"`,
				} );
			}
			if ( paraId ) {
				paraIds.set( id, paraId );
			}
		}
		source = applySplices( source, idSplices );
		writer.setText( part, source );
		this.writeStates( states, paraIds, removedParagraphs );
		this.writePeople( fresh );
	}

	/**
	 * Writes the new words of a comment into its paragraphs. Those nobody
	 * touched, and the looks of the others, stay as they are.
	 * @param node
	 * @param before What the post showed of it.
	 * @param text   What it says now.
	 * @param source
	 * @param p      Prefix of the names.
	 */
	private edits(
		node: XmlElement,
		before: string,
		text: string,
		source: string,
		p: string
	): Splice[] {
		const paragraphs = childElements( node, 'w:p' );
		const old = paragraphs.map( lineOf );
		const last = paragraphs[ paragraphs.length - 1 ];
		if ( ! last || old.join( '\n' ) !== before ) {
			return [
				{
					start: node.start,
					end: node.end,
					text:
						source
							.slice( node.start, node.innerStart )
							.replace( /\s*\/?>$/, '>' ) +
						this.body(
							text,
							p,
							attr( last, 'w14:paraId' ),
							propertiesOf( paragraphs[ 0 ] )
						) +
						`</${ node.name }>`,
				},
			];
		}
		const lines = text.split( '\n' );
		// The last paragraph has the id that replies refer to, so it is always
		// held against the last line.
		let tail = 1;
		while (
			tail < Math.min( old.length, lines.length ) &&
			old.at( -tail ) === lines.at( -tail )
		) {
			tail++;
		}
		const middle = Math.min( old.length, lines.length ) - tail;
		const splices: Splice[] = [];
		paragraphs.forEach( ( paragraph, i ) => {
			const isTail = i >= old.length - tail;
			const at = isTail ? i + lines.length - old.length : i;
			if ( ! isTail && i >= middle ) {
				splices.push( {
					start: paragraph.start,
					end: paragraph.end,
					text: '',
				} );
			} else if ( old[ i ] !== lines[ at ] ) {
				appendAll( splices, editLine( paragraph, lines[ at ], p ) );
			}
		} );
		const added = lines.slice( middle, lines.length - tail );
		if ( added.length ) {
			const next = paragraphs[ old.length - tail ];
			splices.push( {
				start: next.start,
				end: next.start,
				text: added
					.map(
						( line ) =>
							`<${ p }p>${ propertiesOf( next ) }${ runOf(
								line,
								p
							) }</${ p }p>`
					)
					.join( '' ),
			} );
		}
		return splices;
	}

	private body(
		text: string,
		p: string,
		lastId?: string,
		properties = ''
	): string {
		const lines = text.split( '\n' );
		return lines
			.map( ( line, i ) => {
				const id =
					lastId && i === lines.length - 1
						? ` w14:paraId="${ lastId }"`
						: '';
				const mark = i
					? ''
					: `<${ p }r><${ p }annotationRef/></${ p }r>`;
				return `<${ p }p${ id }>${ properties }${ mark }${ runOf(
					line,
					p
				) }</${ p }p>`;
			} )
			.join( '' );
	}

	private usedParagraphIds?: Set< string >;

	private freshParagraphId( source: string ): string {
		if ( ! this.usedParagraphIds ) {
			this.usedParagraphIds = new Set();
			for ( const text of [
				source,
				...Object.values( this.index.parts ).map(
					( part ) => part.source
				),
			] ) {
				for ( const [ , id ] of text.matchAll(
					/:paraId="([0-9A-Fa-f]{8})"/g
				) ) {
					this.usedParagraphIds.add( id.toUpperCase() );
				}
			}
		}
		// Ids have to be below 0x80000000.
		for ( let value = 0x5a000001; ; value++ ) {
			const id = value.toString( 16 ).toUpperCase();
			if ( ! this.usedParagraphIds.has( id ) ) {
				this.usedParagraphIds.add( id );
				return id;
			}
		}
	}

	private writeStates(
		states: Array< { id: string; parent?: string; done: boolean } >,
		paraIds: Map< string, string >,
		removed: Set< string >
	) {
		const { writer } = this;
		const present = writer.find( 'commentsExtended' );
		if ( ! states.length && ! present ) {
			return;
		}
		const part = writer.ensure( 'commentsExtended' );
		let source = writer.text( part );
		const root = rootOf( source );
		const p = prefixOf( root );
		const splices: Splice[] = [];
		let added = '';
		const known = new Set< string >();
		for ( const node of childElements( root, 'w15:commentEx' ) ) {
			const paraId = attr( node, 'w15:paraId' ) ?? '';
			known.add( paraId );
			if ( removed.has( paraId ) ) {
				splices.push( { start: node.start, end: node.end, text: '' } );
				continue;
			}
			const state = states.find(
				( { id } ) => paraIds.get( id ) === paraId
			);
			let text = source.slice( node.start, node.end );
			if ( state ) {
				const done = state.done ? '1' : '0';
				text = /:done="/.test( text )
					? text.replace( /(:done=")[^"]*/, `$1${ done }` )
					: text.replace( /\s*\/?>/, ` ${ p }done="${ done }"$&` );
			}
			// A reply to a comment that is gone becomes a comment.
			if ( removed.has( attr( node, 'w15:paraIdParent' ) ?? '' ) ) {
				text = text.replace( /\s[\w.-]+:paraIdParent="[^"]*"/, '' );
			}
			if ( text !== source.slice( node.start, node.end ) ) {
				splices.push( { start: node.start, end: node.end, text } );
			}
		}
		const entry = ( paraId: string, parent?: string, done = false ) => {
			if ( ! known.has( paraId ) ) {
				known.add( paraId );
				added += `<${ p }commentEx ${ p }paraId="${ paraId }"${
					parent ? ` ${ p }paraIdParent="${ parent }"` : ''
				} ${ p }done="${ done ? 1 : 0 }"/>`;
			}
		};
		for ( const { id, parent, done } of states ) {
			const paraId = paraIds.get( id );
			const parentId = parent && paraIds.get( parent );
			if ( parentId ) {
				entry( parentId );
			}
			if ( paraId ) {
				entry( paraId, parentId, done );
			}
		}
		source = applySplices( source, splices );
		writer.setText( part, added ? appendTo( source, added ) : source );

		// `commentsIds` repeats the paragraph ids; only kept in step.
		const ids = writer.find( 'commentsIds' );
		if ( ids && removed.size ) {
			const text = writer.text( ids );
			writer.setText(
				ids,
				applySplices(
					text,
					childElements( rootOf( text ) )
						.filter( ( node ) =>
							removed.has( attr( node, 'w16cid:paraId' ) ?? '' )
						)
						.map( ( { start, end } ) => ( {
							start,
							end,
							text: '',
						} ) )
				)
			);
		}
		if (
			states.some( ( { id } ) => ! this.index.commentNodes.has( id ) )
		) {
			const name = writer.ensure( 'commentsIds' );
			const text = writer.text( name );
			const q = prefixOf( rootOf( text ) );
			let entries = '';
			for ( const { id } of states ) {
				const paraId = paraIds.get( id );
				if ( paraId && ! text.includes( `"${ paraId }"` ) ) {
					entries += `<${ q }commentId ${ q }paraId="${ paraId }" ${ q }durableId="${ paraId }"/>`;
				}
			}
			if ( entries ) {
				writer.setText( name, appendTo( text, entries ) );
			}
		}
	}

	private writePeople( fresh: NoteSpec[] ) {
		if ( ! fresh.length ) {
			return;
		}
		const part = this.writer.ensure( 'people' );
		const source = this.writer.text( part );
		const root = rootOf( source );
		const p = prefixOf( root );
		const known = new Set(
			childElements( root, 'w15:person' ).map( ( node ) =>
				attr( node, 'w15:author' )
			)
		);
		let added = '';
		for ( const note of fresh ) {
			const author = note.word?.author || note.author || 'WordPress';
			if ( ! known.has( author ) ) {
				known.add( author );
				const name = escapeAttribute( author );
				added += `<${ p }person ${ p }author="${ name }"><${ p }presenceInfo ${ p }providerId="None" ${ p }userId="${ name }"/></${ p }person>`;
			}
		}
		if ( added ) {
			this.writer.setText( part, appendTo( source, added ) );
		}
	}

	/**
	 * Last pass over the main document: replies go beside the comment they
	 * answer, deleted comments leave, and no range is left without its other
	 * half.
	 *
	 * @param source   The new document.
	 * @param original The document it was made from.
	 * @return The document with every comment in place.
	 */
	finish( source: string, original: string ): string {
		const anchors = ( xml: string ) => {
			const map = new Map<
				string,
				{
					start: XmlElement[];
					end: XmlElement[];
					reference: XmlElement[];
				}
			>();
			for ( const element of descendants( rootOf( xml ) ) ) {
				const kind = {
					'w:commentRangeStart': 'start',
					'w:commentRangeEnd': 'end',
					'w:commentReference': 'reference',
				}[ element.tag ] as 'start' | 'end' | 'reference' | undefined;
				if ( kind ) {
					const id = attr( element, 'w:id' ) ?? '';
					if ( ! map.has( id ) ) {
						map.set( id, { start: [], end: [], reference: [] } );
					}
					map.get( id )![ kind ].push( element );
				}
			}
			return map;
		};
		if (
			! this.replies.length &&
			! this.deleted.size &&
			source === original
		) {
			return source;
		}
		const now = anchors( source );
		const before = anchors( original );
		const splices: Splice[] = [];
		const remove = ( element: XmlElement ) => {
			const run = element.parent;
			const whole =
				element.tag === 'w:commentReference' &&
				run?.tag === 'w:r' &&
				childElements( run ).every(
					( item ) => item === element || item.tag === 'w:rPr'
				)
					? run
					: element;
			splices.push( { start: whole.start, end: whole.end, text: '' } );
		};
		for ( const [ id, { start, end, reference } ] of now ) {
			if ( this.deleted.has( id ) ) {
				[ ...start, ...end, ...reference ].forEach( remove );
				continue;
			}
			const wasPaired =
				before.get( id )?.start.length === before.get( id )?.end.length;
			if ( start.length !== end.length && wasPaired ) {
				[ ...start, ...end ].forEach( remove );
			}
		}
		// A comment whose text is gone stays, on the nearest paragraph left.
		for ( const [ id, { reference } ] of before ) {
			if (
				reference.length &&
				! this.deleted.has( id ) &&
				! now.get( id )?.reference.length
			) {
				const place =
					now.get( id )?.end[ 0 ] ?? now.get( id )?.start[ 0 ];
				const root = rootOf( source );
				const paragraph = place
					? nearestParagraph( place )
					: nearestLeft( rootOf( original ), root, id );
				if ( paragraph && paragraph.innerEnd !== paragraph.end ) {
					splices.push( {
						start: paragraph.innerEnd,
						end: paragraph.innerEnd,
						text: this.referenceXml( id ),
					} );
				}
			}
		}
		for ( const reply of this.replies ) {
			const id = this.commentOf.get( reply.id )!;
			const parent = this.threadOf( reply );
			const place = parent === undefined ? undefined : now.get( parent );
			const insert = (
				element: XmlElement | undefined,
				text: string
			) => {
				if ( element ) {
					splices.push( {
						start: element.end,
						end: element.end,
						text,
					} );
				}
			};
			const p = this.writer.prefix;
			if ( place?.start[ 0 ] && place.end[ 0 ] ) {
				insert( place.start[ 0 ], this.startXml( id ) );
				insert(
					place.end[ 0 ],
					`<${ p }commentRangeEnd ${ p }id="${ id }"/>`
				);
			}
			const reference = place?.reference[ 0 ];
			insert(
				reference?.parent?.tag === 'w:r' ? reference.parent : reference,
				this.referenceXml( id )
			);
		}
		return applySplices( source, splices );
	}
}

function nearestParagraph( element: XmlElement ): XmlElement | undefined {
	for ( let at: XmlElement | undefined = element; at; at = at.parent ) {
		if ( at.tag === 'w:p' ) {
			return at;
		}
	}
	const siblings = childElements( element.parent );
	const at = siblings.indexOf( element );
	return (
		siblings.slice( at ).find( ( { tag } ) => tag === 'w:p' ) ??
		siblings
			.slice( 0, at )
			.reverse()
			.find( ( { tag } ) => tag === 'w:p' )
	);
}

/**
 * The paragraph that is left next to where a comment was.
 * @param before Root of the document it was in.
 * @param now    Root of the new document.
 * @param id     Id of the comment.
 */
function nearestLeft(
	before: XmlElement,
	now: XmlElement,
	id: string
): XmlElement | undefined {
	const nameOf = ( item: XmlElement ) =>
		attr( item, 'w14:paraId' ) ?? item.src.slice( item.start, item.end );
	const left = new Map< string, XmlElement >();
	const paragraphs = [ ...descendants( now, 'w:p' ) ].filter(
		( item ) => item.innerEnd !== item.end
	);
	paragraphs.forEach( ( item ) => left.set( nameOf( item ), item ) );
	const old = [ ...descendants( before, 'w:p' ) ];
	const at = old.findLastIndex( ( item ) =>
		[ ...descendants( item, 'w:commentReference' ) ].some(
			( reference ) => attr( reference, 'w:id' ) === id
		)
	);
	for ( let away = 0; away < old.length; away++ ) {
		for ( const other of [ old[ at + away ], old[ at - away ] ] ) {
			const found = other && left.get( nameOf( other ) );
			if ( found ) {
				return found;
			}
		}
	}
	return paragraphs.pop();
}
