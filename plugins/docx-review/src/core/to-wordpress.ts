/**
 * The neutral document model as post content with suggestions and notes.
 * docs/mapping.md says what each tracked change becomes, and why.
 */
import { appendAll } from './append-all.ts';
import {
	createBlock,
	excerptOf,
	hashBlock,
	hashString,
	remapNoteIds,
	serializeBlocks,
	walkBlocks,
} from './blocks.ts';
import type { Block, TableRowAttributes } from './blocks.ts';
import { hostOf } from './external.ts';
import {
	canonicalMarks,
	commentMark,
	disarm,
	EMPTY_CELL,
	formatElements,
	isSafeLink,
	LINKED_PICTURE,
	markKey,
	OBJECT,
	PLACEHOLDER,
	protectSpaces,
	serializeRichText,
	suggestionMark,
	suggestionOf,
	TAB,
} from './html.ts';
import type { FormatDescriptor, Mark, Run, SuggestionScope } from './html.ts';
import { ListNumbers } from './list-numbers.ts';
import type { NumberChanges } from './list-numbers.ts';
import type {
	Change,
	ChangeKind,
	DocBlock,
	DocxComment,
	DocxDocument,
	FootnoteBody,
	Inline,
	Loss,
	NoteSpec,
	Paragraph,
	ParagraphFormat,
	Table,
	TableCell,
	TableRow,
	TextFormat,
	WordPressImport,
} from './types.ts';

export { remapNoteIds };

/** The document with every change accepted, or with every change rejected. */
type State = 'accept' | 'reject';

/** Where a unit shows: in both states, one, or neither (inserted, then deleted). */
type Side = 'both' | State | 'none';

/** One paragraph of the post. */
interface TextUnit {
	type: 'text';
	side: Side;
	/** Source paragraph whose mark ends it. */
	key: string;
	/** Its format in each state; the same object when nothing changes it. */
	format: Record< State, ParagraphFormat >;
	inlines: Inline[];
	/** The change that adds or removes it, or changes its format. */
	change?: string;
	/** The deletion of a paragraph that is itself an insertion. */
	removal?: string;
	/** A change to its format that is decided on its own. */
	formatChange?: string;
	/** Changes further up that decide its number. */
	numberChanges?: NumberChanges;
	/** Further changes that are settled with it. */
	settled: string[];
	/**
	 * For a paragraph that stands in for others or is replaced by them: the
	 * changes that make it so. All others stay open in it.
	 */
	group?: Set< string >;
	/** The same in every version of a paragraph of which one survives. */
	versionOf?: string;
	/**
	 * Changes in its text that keep a note of their own but are decided with
	 * its paragraph, or with the other text that has the same key.
	 */
	link?: { key: string; ids: Set< string > };
}

interface TableSections {
	head: TableRowAttributes[];
	body: TableRowAttributes[];
}

interface TableUnit {
	type: 'table';
	side: Side;
	key: string;
	table: Table;
	change?: string;
	settled: string[];
}

type Unit = TextUnit | TableUnit;

/**
 * A list item with its nested lists, a list or quote with its children, or a
 * spacer: an empty list item that holds only the list below it, for a level
 * the document skips.
 */
interface Node {
	kind: 'unit' | 'list' | 'quote' | 'spacer';
	unit?: Unit;
	children: Node[];
	ordered?: boolean;
	numId?: string;
	start?: number;
	/** A list that continues the one above or goes on below, without a gap. */
	isContinued?: { above: boolean; below: boolean };
}

type FootnoteInline = Extract< Inline, { type: 'footnote' } >;
type ImageInline = Extract< Inline, { type: 'image' } >;

const REMOVED_KINDS: Record< State, Set< ChangeKind > > = {
	accept: new Set< ChangeKind >( [
		'delete',
		'move-from',
		'paragraph-delete',
		'row-delete',
		'cell-delete',
	] ),
	reject: new Set< ChangeKind >( [
		'insert',
		'move-to',
		'paragraph-insert',
		'row-insert',
		'cell-insert',
	] ),
};

const STATES: State[] = [ 'reject', 'accept' ];

/** Changes of which every mix is tried, to see if the lines of a cell hold. */
const MOST_TRIED = 8;

/** Above every WordPress user id; the server swaps these for its own. */
const FIRST_AUTHOR = 9000000000000;

/** The server refuses a larger payload (64 KB); some room is left for ids. */
const PAYLOAD_LIMIT = 60000;

/** Pictures browsers cannot show. */
const UNSUPPORTED_IMAGE = /\.(?:emf|wmf|tiff?|pict?|eps|emz|wmz)$/i;

/**
 * What to say about a tracked change that no suggestion stands for. The reader
 * reports the kinds that never have one.
 */
const UNUSED_CHANGES: Partial< Record< ChangeKind, [ string, string ] > > = {
	format: [
		'format-change',
		'A tracked formatting change WordPress cannot show stays in the file.',
	],
	'paragraph-format': [
		'paragraph-format-change',
		'A tracked change to paragraph settings WordPress does not have stays in the file.',
	],
	numbering: [
		'numbering-change',
		'A tracked change to list numbering stays in the file.',
	],
};

const REPORTED_CHANGES = new Set< ChangeKind >( [
	'table-format',
	'section-format',
	'cell-merge',
] );

/**
 * Converts a document to post content with notes.
 *
 * @param doc              Document.
 * @param options
 * @param options.importId Tells this import from others into the same post:
 *                         letters, digits, `-` and `_`. The same document
 *                         gives the same ID when there is none.
 */
export function toWordPress(
	doc: DocxDocument,
	{ importId }: { importId?: string } = {}
): WordPressImport {
	return new Importer( doc ).run( importId );
}

class Importer {
	private doc: DocxDocument;
	private notes: NoteSpec[] = [];
	private authors = new Map< string, number >();
	private commentNotes = new Map< string, number >();
	private threads?: ReturnType< typeof threadsOf >;
	private numbers = new ListNumbers();
	private footnotes: WordPressImport[ 'footnotes' ] = [];
	private footnoteUses = new Map< string, number >();
	private losses = new Map< string, Loss >();
	private used = new Set< string >();
	/** Pictures a placeholder stands in for, each reported once. */
	private missingImages = new Set< object >();
	/** Changes decided together: change id → another of its group. */
	private groups = new Map< string, string >();
	/** Structural suggestions, to write their group on at the end. */
	private grouped: Array< {
		change: string;
		marker: Record< string, unknown >;
		operation: Record< string, unknown >;
	} > = [];
	/** Lists with a number that depends on one of the changes further up. */
	private openNumbers: Array< {
		block: Block;
		change: string;
		reject: number;
		accept: number;
	} > = [];
	/** Notes for one change in the versions of one paragraph. */
	private copies = new Map< string, NoteSpec[] >();
	/** Notes of one author that are decided together, by a key. */
	private links = new Map< string, NoteSpec[] >();
	/** Changes that are decided with another one: its ID → all of them. */
	private along = new Map< string, string[][] >();
	/** Changes to more than one paragraph of a chain. */
	private spread = new Set< string >();
	private stats = { paragraphs: 0, tables: 0 };
	/** Levels of the list items, as the source has them. */
	private levels = new Map< Block, number >();

	constructor( doc: DocxDocument ) {
		this.doc = doc;
		const moves = new Map< string, string >();
		for ( const change of Object.values( doc.changes ) ) {
			if ( change.moveName && /^move/.test( change.kind ) ) {
				const other = moves.get( change.moveName );
				if ( other ) {
					this.join( other, change.id );
				}
				moves.set( change.moveName, change.id );
			}
		}
	}

	run( importId?: string ): WordPressImport {
		const { doc } = this;
		const blocks = this.layout( this.units( doc.blocks ) ).flatMap(
			( node ) => this.emit( node )
		);
		if ( ! blocks.length ) {
			blocks.push( createBlock( 'core/paragraph', {}, { content: '' } ) );
		}
		this.placeComments( blocks );
		if ( this.footnotes.length ) {
			blocks.push( createBlock( 'core/footnotes' ) );
		}
		if ( this.footnotes.length > doc.footnotes.length ) {
			this.lose(
				'footnote-numbers',
				'While a change to a footnote is undecided, its old and new version are both listed, so the numbers after it are higher than in the document. They are right again once it is decided.'
			);
		}
		this.proposeNumbers();
		this.writeGroups();
		for ( const note of this.notes ) {
			const known = new Set< string[] >();
			// This also visits the changes it adds.
			for ( const id of note.word.changeIds ?? [] ) {
				for ( const ids of this.along.get( id ) ?? [] ) {
					if ( ! known.has( ids ) ) {
						known.add( ids );
						this.settle( note, ids );
					}
				}
			}
		}
		this.reportUnusedChanges();
		walkBlocks( blocks, ( block, parents ) => {
			block.innerContent = block.innerContent.map(
				( html ) =>
					html && disarm( html, block.name === 'core/paragraph' )
			);
			const docx = block.attrs.metadata?.docx;
			if ( ! docx || docx.spacer ) {
				return;
			}
			docx.h = hashBlock( block );
			const depth =
				parents.filter( ( { name } ) => name === 'core/list' ).length -
				1;
			if (
				block.name === 'core/list-item' &&
				this.levels.get( block ) !== depth
			) {
				this.lose(
					'list-level',
					'List items that skip a level are shown one or more levels too high. Their level is kept for export.',
					docx.k
				);
			}
		} );
		const content = serializeBlocks( blocks );
		this.linkCopies( importId ?? hashString( content ) );
		return {
			...( doc.title && { title: doc.title } ),
			content,
			notes: this.notes,
			footnotes: this.footnotes.map( ( footnote ) => ( {
				...footnote,
				content: disarm( footnote.content, false ),
			} ) ),
			media: doc.media,
			losses: [ ...doc.losses, ...this.losses.values() ],
			stats: {
				...this.stats,
				suggestions: this.notes.filter(
					( note ) => note.kind === 'suggestion'
				).length,
				comments: doc.comments.length,
				footnotes: doc.footnotes.length,
				authors: [
					...new Set( [
						...Object.values( doc.changes ).map(
							( change ) => change.author
						),
						...doc.comments.map( ( comment ) => comment.author ),
					] ),
				],
			},
		};
	}

	// Changes.

	private change( id: string ): Change {
		return this.doc.changes[ id ];
	}

	// Whether any of the changes takes something out of a state.
	private isGone( state: State, ids: Array< string | undefined > ): boolean {
		return ids.some(
			( id ) =>
				id !== undefined &&
				this.doc.changes[ id ] &&
				REMOVED_KINDS[ state ].has( this.doc.changes[ id ].kind )
		);
	}

	// Whether one person made both changes at the same time, as Word shows
	// them. Others are separate suggestions.
	private isSameAuthor( a: string, b: string ): boolean {
		return this.change( a )?.author === this.change( b )?.author;
	}

	private isSameHand( a: string, b: string ): boolean {
		const [ one, other ] = [ this.change( a ), this.change( b ) ];
		return (
			!! one &&
			!! other &&
			one.author === other.author &&
			one.date === other.date
		);
	}

	// The first of the changes that takes something out of a state.
	private cause( ids: string[], state: State ): string | undefined {
		return ids.find( ( id ) => this.isGone( state, [ id ] ) );
	}

	private authorId( name: string ): number {
		if ( ! this.authors.has( name ) ) {
			this.authors.set( name, FIRST_AUTHOR + this.authors.size + 1 );
		}
		return this.authors.get( name )!;
	}

	// Records something of the document that WordPress does not show.
	private lose( code: string, message: string, key?: string ) {
		const loss = this.losses.get( code );
		if ( loss ) {
			loss.count++;
			if ( key && ! loss.keys?.includes( key ) ) {
				loss.keys = [ ...( loss.keys ?? [] ), key ];
			}
		} else {
			this.losses.set( code, {
				severity: 'preserved',
				code,
				message,
				count: 1,
				...( key && { keys: [ key ] } ),
			} );
		}
	}

	// Reports text that is in neither state of what is decided as a whole.
	private loseTwice( key: string ) {
		this.lose(
			'added-and-removed',
			'Text that was added and removed again, next to a paragraph break or list item that was too, is not shown. It stays in the file.',
			key
		);
	}

	// Reports changes to paragraphs that one suggestion decides.
	private checkCombined( ids: string[], key: string ) {
		if ( ids.some( ( id ) => ! this.isSameHand( id, ids[ 0 ] ) ) ) {
			this.lose(
				'combined-marks',
				'Some changes to neighbouring paragraphs, or to a paragraph and its text, depend on each other, so a decision on one of them decides all of them.',
				key
			);
		}
	}

	private root( id: string ): string {
		let at = id;
		while ( this.groups.has( at ) ) {
			at = this.groups.get( at )!;
		}
		return at;
	}

	// Has two changes decided together.
	private join( a: string, b: string ) {
		const [ first, second ] = [ this.root( a ), this.root( b ) ];
		if ( first !== second ) {
			this.groups.set( second, first );
		}
	}

	// Paragraphs: which show in which state.

	// Splits blocks into units, joining paragraphs over tracked marks.
	private units( blocks: DocBlock[] ): Unit[] {
		const units: Unit[] = [];
		let chain: Paragraph[] = [];
		const flush = () => {
			if ( chain.length ) {
				appendAll( units, this.chainUnits( chain ) );
				chain = [];
			}
		};
		for ( const block of blocks.map( standIn ) ) {
			if ( block.type === 'paragraph' ) {
				chain.push( block );
				if ( ! block.markChanges.length ) {
					flush();
				}
				continue;
			}
			// The reader has reported an opaque block already.
			flush();
			if ( block.type === 'table' ) {
				this.countInTable( block );
				units.push( this.tableUnit( block ) );
			}
		}
		flush();
		return units;
	}

	private formatIn( state: State, paragraph: Paragraph ): ParagraphFormat {
		return state === 'reject' && paragraph.formatChange
			? paragraph.formatChange.before
			: paragraph.format;
	}

	/*
	 * Paragraphs whose marks are tracked, in stretches that can be decided on
	 * their own whatever happens to the rest. An added or removed paragraph is
	 * one when nothing in it can outlive its mark. Any other paragraph with a
	 * tracked mark may join the next one, and so on up to a mark that stays.
	 */
	private chainUnits( chain: Paragraph[] ): TextUnit[] {
		const seen = new Set< string >();
		for ( const { inlines, markChanges } of chain ) {
			const own = new Set( [
				...inlines.flatMap( ( { changes } ) => changes ),
				...markChanges,
			] );
			for ( const id of own ) {
				( seen.has( id ) ? this.spread : seen ).add( id );
			}
		}
		const units: TextUnit[] = [];
		let stretch: Paragraph[] = [];
		for ( const paragraph of chain ) {
			if ( ! stretch.length && this.isWhole( paragraph ) ) {
				units.push( this.wholeUnit( paragraph ) );
				continue;
			}
			stretch.push( paragraph );
			if ( ! paragraph.markChanges.length ) {
				appendAll( units, this.stretchUnits( stretch ) );
				stretch = [];
			}
		}
		if ( stretch.length ) {
			appendAll( units, this.stretchUnits( stretch ) );
		}
		const formatChanges = new Map(
			chain.map( ( { key, formatChange } ) => [
				key,
				formatChange?.change,
			] )
		);
		return units.map( ( unit ) =>
			this.numbered( unit, formatChanges.get( unit.key ) )
		);
	}

	// Whether a paragraph's text goes whenever its tracked mark does.
	private isWhole( { inlines, markChanges }: Paragraph ): boolean {
		return (
			markChanges.length > 0 &&
			markChanges.every( ( mark ) => {
				const state = this.isGone( 'reject', [ mark ] )
					? 'reject'
					: 'accept';
				return inlines.every( ( { changes } ) =>
					changes.some(
						( id ) =>
							id === mark ||
							( this.isGone( state, [ id ] ) &&
								this.isSameAuthor( id, mark ) )
					)
				);
			} )
		);
	}

	// An added or removed paragraph, or one that is both.
	private wholeUnit( paragraph: Paragraph ): TextUnit {
		const { key, format, inlines, markChanges, formatChange } = paragraph;
		const insertion = this.cause( markChanges, 'reject' );
		const removal = this.cause( markChanges, 'accept' );
		// What the same person did to the text goes with the mark. Done at
		// another time, it has a note of its own.
		const related = inlines
			.flatMap( ( { changes } ) => changes )
			.filter( ( id ) =>
				markChanges.some(
					( mark ) =>
						this.isSameAuthor( id, mark ) &&
						this.isGone( 'reject', [ id ] ) ===
							this.isGone( 'reject', [ mark ] )
				)
			);
		const isOwn = ( id: string ) =>
			markChanges.some(
				( mark ) =>
					this.isSameHand( id, mark ) &&
					this.isGone( 'reject', [ id ] ) ===
						this.isGone( 'reject', [ mark ] )
			);
		const own = [ ...markChanges, ...related.filter( isOwn ) ];
		const others = new Set( related.filter( ( id ) => ! isOwn( id ) ) );
		const link = others.size > 0 && { link: { key, ids: others } };
		if ( link ) {
			this.checkCombined( [ ...markChanges, ...others ], key );
		}
		if ( insertion && removal ) {
			if ( formatChange ) {
				this.checkCombined( [ insertion, formatChange.change ], key );
			}
			return {
				type: 'text',
				side: 'none',
				key,
				format: { accept: format, reject: format },
				inlines: [ ...inlines ],
				change: insertion,
				removal,
				settled: [
					...own,
					...( formatChange ? [ formatChange.change ] : [] ),
				],
				...link,
			};
		}
		return {
			...this.paragraphIn(
				insertion ? 'accept' : 'reject',
				paragraph,
				own
			),
			inlines: [ ...inlines ],
			change: markChanges[ 0 ],
			...link,
		};
	}

	/*
	 * The change to a paragraph's format, when it is decided apart from the
	 * changes that add, remove, split or join the paragraph.
	 */
	private ownFormatChange(
		paragraph: Paragraph,
		others: string[]
	): string | undefined {
		const id = paragraph.formatChange?.change;
		return id &&
			others.length &&
			! others.some( ( other ) => this.isSameHand( id, other ) ) &&
			this.keepsKind( paragraph )
			? id
			: undefined;
	}

	private keepsKind( paragraph: Paragraph ): boolean {
		return isSameKind(
			this.formatIn( 'reject', paragraph ),
			this.formatIn( 'accept', paragraph )
		);
	}

	// Whether a change to a paragraph's settings shows in no block.
	private isSilentFormat( paragraph: Paragraph ): boolean {
		return isSameFormat(
			this.formatIn( 'reject', paragraph ),
			this.formatIn( 'accept', paragraph )
		);
	}

	// A paragraph that one state has and the other does not.
	private paragraphIn(
		state: State,
		paragraph: Paragraph,
		causes: string[],
		group = causes
	): TextUnit {
		const format = this.formatIn( state, paragraph );
		const own = this.ownFormatChange( paragraph, group );
		const isShown = own && ! this.isSilentFormat( paragraph );
		return {
			type: 'text',
			side: state,
			key: paragraph.key,
			format: isShown
				? {
						accept: this.formatIn( 'accept', paragraph ),
						reject: this.formatIn( 'reject', paragraph ),
					}
				: { accept: format, reject: format },
			inlines: [],
			...( isShown && { formatChange: own } ),
			settled: [
				...causes,
				...( paragraph.formatChange && ! own
					? [ paragraph.formatChange.change ]
					: [] ),
			],
		};
	}

	/*
	 * The changes to the marks of a stretch, which are decided together. A mark
	 * that was added and removed again is in neither state. It belongs to them
	 * only when one of its changes is decided here anyway.
	 */
	private changesToMarks( stretch: Paragraph[] ): Set< string > {
		const group = new Set< string >();
		const shown = new Set< string >();
		const twice: string[][] = [];
		for ( const paragraph of stretch ) {
			const { inlines, markChanges, formatChange } = paragraph;
			if (
				STATES.every( ( state ) => this.isGone( state, markChanges ) )
			) {
				twice.push( [
					...markChanges,
					...( formatChange ? [ formatChange.change ] : [] ),
				] );
			} else {
				markChanges.forEach( ( id ) => group.add( id ) );
			}
			for ( const { changes } of inlines ) {
				changes.forEach( ( id ) => shown.add( id ) );
			}
			if ( formatChange && ! this.keepsKind( paragraph ) ) {
				group.add( formatChange.change );
			}
		}
		let size;
		do {
			size = group.size;
			for ( const ids of twice ) {
				if (
					ids.some(
						( id ) =>
							group.has( id ) ||
							shown.has( id ) ||
							this.spread.has( id )
					)
				) {
					ids.forEach( ( id ) => group.add( id ) );
				}
			}
		} while ( group.size > size );
		return group;
	}

	/*
	 * Paragraphs that join up differently with the changes to their marks
	 * accepted or rejected. A paragraph that is the same one either way becomes
	 * one block, one that is there only one way a block to insert or remove,
	 * and paragraphs that split or merge are replaced as a group. All other
	 * changes stay open in each of them.
	 */
	private stretchUnits( stretch: Paragraph[] ): TextUnit[] {
		interface Result {
			state: State;
			first: number;
			/** Index of the paragraph whose mark ends it and gives its format. */
			last: number;
			inlines: Inline[];
		}
		const group = this.changesToMarks( stretch );
		const ids = [ ...group ];
		const inGroup = ( changes: string[] ) =>
			changes.filter( ( id ) => group.has( id ) );
		const order = new Map< Inline, number >();
		const owner = new Map< Inline, number >();
		stretch.forEach( ( { inlines, key }, index ) =>
			inlines.forEach( ( inline ) => {
				order.set( inline, order.size );
				owner.set( inline, index );
				if (
					STATES.every( ( state ) =>
						this.isGone( state, inGroup( inline.changes ) )
					)
				) {
					this.loseTwice( key );
				}
			} )
		);
		const results: Record< State, Result[] > = { accept: [], reject: [] };
		for ( const state of STATES ) {
			let inlines: Inline[] = [];
			stretch.forEach( ( paragraph, index ) => {
				for ( const inline of paragraph.inlines ) {
					if ( ! this.isGone( state, inGroup( inline.changes ) ) ) {
						inlines.push( inline );
					}
				}
				if (
					! this.isGone( state, paragraph.markChanges ) ||
					( index === stretch.length - 1 && inlines.length )
				) {
					results[ state ].push( {
						state,
						first: inlines.length
							? owner.get( inlines[ 0 ] )!
							: index,
						last: index,
						inlines,
					} );
					inlines = [];
				}
			} );
		}

		// Link the results that share text, then those that share only a mark.
		const links = new Map< Result, Set< Result > >();
		const link = ( a: Result, b: Result ) => {
			links.set( a, ( links.get( a ) ?? new Set() ).add( b ) );
			links.set( b, ( links.get( b ) ?? new Set() ).add( a ) );
		};
		const holder = new Map< Inline, Result >();
		for ( const result of results.accept ) {
			result.inlines.forEach( ( inline ) =>
				holder.set( inline, result )
			);
		}
		for ( const result of results.reject ) {
			for ( const inline of result.inlines ) {
				const other = holder.get( inline );
				if ( other ) {
					link( result, other );
				}
			}
		}
		const byMark = new Map(
			results.accept.map( ( result ) => [ result.last, result ] )
		);
		for ( const result of results.reject ) {
			const other = byMark.get( result.last );
			if ( other && ! links.has( result ) && ! links.has( other ) ) {
				link( result, other );
			}
		}
		const components: Result[][] = [];
		const done = new Set< Result >();
		for ( const start of [ ...results.reject, ...results.accept ] ) {
			if ( done.has( start ) ) {
				continue;
			}
			const component = new Set( [ start ] );
			for ( const result of component ) {
				done.add( result );
				links
					.get( result )
					?.forEach( ( next ) => component.add( next ) );
			}
			components.push(
				[ ...component ].sort(
					( a, b ) =>
						Number( a.state === 'accept' ) -
							Number( b.state === 'accept' ) || a.last - b.last
				)
			);
		}

		// Whether one block can stand for the paragraph in both states.
		const isOneBlock = ( members: Result[] ) => {
			const [ before, after ] = members;
			if ( members.length !== 2 || before.state === after.state ) {
				return false;
			}
			const old = stretch[ before.last ];
			const now = stretch[ after.last ];
			return old === now
				? this.keepsKind( now )
				: isSameFormat(
						this.formatIn( 'reject', old ),
						this.formatIn( 'accept', now )
					) &&
						[ old, now ].every(
							( paragraph ) =>
								! paragraph.formatChange ||
								group.has( paragraph.formatChange.change ) ||
								this.isSilentFormat( paragraph )
						);
		};
		// The group's own changes to the text of such a block.
		const shownIn = ( members: Result[] ) =>
			members.flatMap( ( { inlines } ) =>
				inlines.flatMap( ( { changes } ) => inGroup( changes ) )
			);
		const single = components.filter( isOneBlock );
		const isStructural = single.length < components.length;
		const marked = single.map( shownIn ).filter( ( { length } ) => length );
		const shown = new Set( marked.flat() );
		/*
		 * The suggestions of one author can be linked. Of several authors, one
		 * suggestion in the text can stand for the whole group. With more, or
		 * with paragraphs that come and go, a decision on one of them would
		 * leave the others open: then all are replaced.
		 */
		const isLinked = ids.every( ( id ) =>
			this.isSameAuthor( id, ids[ 0 ] )
		);
		const isReplaced =
			! isLinked &&
			marked.length > 0 &&
			( isStructural || marked.length > 1 || shown.size > 1 );
		if ( ! isStructural && ! isReplaced && ids.length > 1 ) {
			for ( const id of ids ) {
				// A change that goes on elsewhere has its suggestion there.
				if ( shown.has( id ) || this.spread.has( id ) ) {
					addTo( this.along, id, ids );
				}
			}
		}
		const linked = isLinked &&
			marked.length > 0 && {
				link: { key: stretch[ stretch.length - 1 ].key, ids: group },
			};
		if ( isStructural || isReplaced ) {
			ids.forEach( ( id ) => this.join( ids[ 0 ], id ) );
		}
		if ( isStructural || isReplaced || shown.size ) {
			this.checkCombined( ids, stretch[ stretch.length - 1 ].key );
		}

		const placed: Array< { at: number; unit: TextUnit } > = [];
		// A group is decided together, so one note in each state names all of
		// its changes: whatever is decided, one of the two is left to tell.
		const listed = new Set< State >();
		for ( const members of components ) {
			const isShared = shownIn( members ).length > 0;
			if ( isOneBlock( members ) && ! ( isReplaced && isShared ) ) {
				const [ before, after ] = members;
				const paragraph = stretch[ after.last ];
				const shared = before.inlines.find(
					( inline ) => holder.get( inline ) === after
				);
				placed.push( {
					// In each state the results cover separate stretches, so
					// a paragraph within both is in the right order for both.
					at: shared ? owner.get( shared )! : after.last,
					unit: {
						type: 'text',
						side: 'both',
						key: paragraph.key,
						format: {
							reject: this.formatIn(
								'reject',
								stretch[ before.last ]
							),
							accept: this.formatIn( 'accept', paragraph ),
						},
						inlines: [
							...new Set( [
								...before.inlines,
								...after.inlines,
							] ),
						].sort( ( a, b ) => order.get( a )! - order.get( b )! ),
						settled: [],
						...linked,
						...( paragraph.formatChange &&
							before.last === after.last &&
							! this.isSilentFormat( paragraph ) && {
								change: paragraph.formatChange.change,
							} ),
					},
				} );
				continue;
			}
			// Paragraphs that come or go, a split, a merge, or another kind of
			// block.
			const formats = members.flatMap( ( { last } ) => {
				const paragraph = stretch[ last ];
				return paragraph.formatChange &&
					! this.ownFormatChange( paragraph, ids )
					? [ paragraph ]
					: [];
			} );
			const added = formats.map(
				( { formatChange } ) => formatChange!.change
			);
			const lead = ids[ 0 ] ?? added[ 0 ];
			added.forEach( ( id ) => this.join( lead, id ) );
			const own = added.some( ( id ) => ! group.has( id ) )
				? new Set( [ ...ids, ...added ] )
				: group;
			const combined = formats.find(
				( paragraph ) => ! this.isSilentFormat( paragraph )
			);
			if (
				combined &&
				members.length > 1 &&
				stretch.some( ( { markChanges } ) => markChanges.length )
			) {
				this.lose(
					'combined-paragraph',
					'A split or joined paragraph and a tracked change to its format are decided together.',
					combined.key
				);
			}
			/*
			 * Only one of the copies survives, so each shows every other
			 * change to its text, still to decide. The editor decides one
			 * mark per note, so each copy has a note of its own for it.
			 */
			const first = Math.min(
				...members.map( ( member ) => member.first )
			);
			const named = new Set< State >();
			for ( const { state, last, first: at, inlines } of members ) {
				const other = state === 'accept' ? 'reject' : 'accept';
				const change =
					this.cause(
						inGroup( stretch[ last ].markChanges ),
						other
					) ?? lead;
				placed.push( {
					at,
					unit: {
						...this.paragraphIn(
							state,
							stretch[ last ],
							[
								change,
								...( listed.has( state ) ? [] : ids ),
								...( named.has( state ) ? [] : added ),
							],
							ids
						),
						inlines: [ ...inlines ],
						change,
						group: own,
						...linked,
						...( members.length > 1 && {
							versionOf: stretch[ first ].key,
						} ),
					},
				} );
				listed.add( state );
				named.add( state );
			}
		}
		return placed
			.sort(
				( a, b ) =>
					a.at - b.at ||
					Number( b.unit.side === 'reject' ) -
						Number( a.unit.side === 'reject' )
			)
			.map( ( { unit } ) => unit );
	}

	// Gives a list item its number in each state, and counts what else has one.
	private numbered( unit: TextUnit, formatChange?: string ): TextUnit {
		const { side, format } = unit;
		const accept = numberingOf( format.accept );
		if ( side === 'none' && ! accept ) {
			return unit;
		}
		const ids = [
			unit.change,
			unit.removal,
			// It can change the list without a suggestion that shows it.
			side === 'both' ? formatChange : undefined,
		].filter( ( id ) => id !== undefined );
		let numbers: ReturnType< ListNumbers[ 'count' ] >;
		if ( side === 'none' ) {
			// It counts once one of its two changes is decided.
			numbers = this.numbers.next( accept! );
			this.numbers.depend( accept!, ids );
		} else {
			const isAccepted = side !== 'reject';
			numbers = this.numbers.count( {
				read:
					isAccepted && isCounted( format.accept )
						? accept
						: undefined,
				accept: isAccepted ? accept : undefined,
				reject:
					side !== 'accept'
						? numberingOf( format.reject )
						: undefined,
				ids,
			} );
		}
		const withNumber = ( state: State ): ParagraphFormat => {
			const { list } = format[ state ];
			return list?.ordered && numbers[ state ] !== undefined
				? {
						...format[ state ],
						list: { ...list, start: numbers[ state ] },
					}
				: format[ state ];
		};
		return {
			...unit,
			...( numbers.changes && { numberChanges: numbers.changes } ),
			format: {
				accept: withNumber( 'accept' ),
				reject: withNumber( 'reject' ),
			},
		};
	}

	/*
	 * Counts the numbered paragraphs in a table: a list below it can go on
	 * from them. `outer` are the changes to the rows and cells around it.
	 */
	private countInTable( { rows }: Table, outer: string[][] = [] ) {
		for ( const { changes, movedBy, cells } of rows ) {
			for ( const { change, blocks } of cells ) {
				const around = [
					...outer,
					changes,
					...( change ? [ [ change ] ] : [] ),
				];
				// A row goes with a move only when all of it moves.
				const isMoved = ( state: State ) =>
					!! movedBy?.length &&
					movedBy.every( ( id ) => this.isGone( state, [ id ] ) );
				for ( const block of blocks ) {
					if ( block.type === 'table' ) {
						this.countInTable( block, [
							...around,
							...( STATES.some( isMoved ) ? [ movedBy! ] : [] ),
						] );
					} else if ( block.type === 'paragraph' ) {
						this.countInCell( block, [
							...around,
							block.markChanges,
							...( STATES.some( isMoved ) ? [ movedBy! ] : [] ),
						] );
					}
				}
			}
		}
	}

	private countInCell( paragraph: Paragraph, changes: string[][] ) {
		const [ reject, accept ] = STATES.map( ( state ) =>
			changes.some( ( ids ) => this.isGone( state, ids ) )
				? undefined
				: numberingOf( this.formatIn( state, paragraph ) )
		);
		const isRead =
			isCounted( paragraph.format ) &&
			! this.isGone( 'accept', paragraph.markChanges );
		const { formatChange } = paragraph;
		this.numbers.count( {
			read: isRead ? numberingOf( paragraph.format ) : undefined,
			accept,
			reject,
			ids: [
				...changes.flat(),
				...( formatChange ? [ formatChange.change ] : [] ),
			],
		} );
	}

	// The decisions that the first number of a list depends on: up to two, as
	// with more than one it can be neither of the numbers known. The one that
	// takes the whole list away says nothing about its number.
	private numberDecisions( items: TextUnit[], more: string[] ): string[] {
		const [ first ] = items;
		const rootOf = ( { side, change }: TextUnit ) =>
			side !== 'both' && change ? this.root( change ) : undefined;
		const own = rootOf( first );
		const isWhole = items.every( ( unit ) => rootOf( unit ) === own );
		const found = new Map< string, string >();
		const add = ( id: string ) => {
			const root = this.root( id );
			if ( ! ( isWhole && root === own ) && ! found.has( root ) ) {
				found.set( root, id );
			}
		};
		more.forEach( add );
		for (
			let at = first.numberChanges;
			at && found.size < 2;
			at = at.next
		) {
			add( at.id );
		}
		return [ ...found.values() ];
	}

	/*
	 * The first number of a list. Where it differs with every change rejected
	 * and every change accepted, the list has the one and proposes the other.
	 * With some of several changes decided, or in a list that is itself added
	 * or removed, it can be one that is not known here.
	 */
	private numberOf( items: TextUnit[] ): {
		start?: number;
		open?: { change: string; reject: number; accept: number };
	} {
		const [ reject, accept ] = ( [ 'reject', 'accept' ] as const ).map(
			( state ) =>
				items.find(
					( { side } ) =>
						side === 'both' || side === 'none' || side === state
				)?.format[ state ].list?.start
		);
		const [ first ] = items;
		// The versions of a paragraph above can count in one state only, so a
		// replaced item can decide the number of the next one too.
		const own =
			first.group && reject && accept && reject !== accept
				? [ first.change! ]
				: [];
		const [ change, another ] = this.numberDecisions( items, own );
		if ( change && ( another || ! reject || ! accept ) ) {
			this.lose(
				'open-list-number',
				'The first number of a list can depend on a suggestion further up. Check the number once that suggestion is decided.',
				first.key
			);
		}
		return {
			start: accept ?? reject,
			...( change &&
				reject &&
				accept &&
				reject !== accept && { open: { change, reject, accept } } ),
		};
	}

	// Proposes the numbers of lists together with what they depend on.
	private proposeNumbers() {
		if ( ! this.openNumbers.length ) {
			return;
		}
		const structural = new Map(
			this.grouped.map( ( { change } ) => [
				this.root( change ),
				change,
			] )
		);
		const notes = new Map< string, NoteSpec >();
		for ( const note of this.notes ) {
			for ( const id of note.word.changeIds ?? [] ) {
				if ( ! notes.has( id ) ) {
					notes.set( id, note );
				}
			}
		}
		for ( const { block, change, reject, accept } of this.openNumbers ) {
			const lead = structural.get( this.root( change ) );
			const cause = lead ? undefined : notes.get( change );
			const note = this.proposeAttributes(
				block,
				lead ?? cause?.word.changeIds![ 0 ] ?? change,
				[ { attribute: 'start', before: reject, after: accept } ]
			)!;
			if ( lead ) {
				this.grouped.push( {
					change: lead,
					marker: block.attrs.metadata.suggestion,
					operation: note.payload!.operations[ 0 ],
				} );
			} else if ( cause ) {
				addTo( this.links, `number ${ cause.id }`, cause );
				addTo( this.links, `number ${ cause.id }`, note );
			}
		}
	}

	private tableUnit( table: Table ): TableUnit {
		const isIn = ( state: State ) =>
			this.tableRows( table, state ).length > 0;
		const changes = this.changesIn( table );
		const side = sideOf( isIn( 'accept' ), isIn( 'reject' ) );
		let change: string | undefined = changes[ 0 ];
		if ( side !== 'both' ) {
			change = this.cause(
				changes,
				side === 'reject' ? 'accept' : 'reject'
			);
		}
		return {
			type: 'table',
			side,
			key: table.key,
			table,
			change,
			settled: changes,
		};
	}

	// Every change in a table that its rows or cells show.
	private changesIn( table: Table ): string[] {
		const ids = new Set< string >();
		const add = ( changes: string[] ) =>
			changes.forEach( ( id ) => ids.add( id ) );
		const visit = ( blocks: DocBlock[] ) => {
			for ( const block of blocks ) {
				if ( block.type === 'table' ) {
					visitTable( block );
				} else if ( block.type === 'paragraph' ) {
					add( block.markChanges );
					for ( const inline of block.inlines ) {
						add( inline.changes );
						const { formatChange } = inline;
						if (
							formatChange &&
							formatDelta( formatChange.before, inline.format )
						) {
							add( [ formatChange.change ] );
						}
						if ( inline.type === 'footnote' ) {
							add( this.footnoteChanges( inline ) );
						}
					}
				}
			}
		};
		const visitTable = ( { rows, formatChange }: Table ) => {
			const isMerged = !! formatChange?.before;
			if ( isMerged ) {
				add( [ formatChange!.change ] );
			}
			for ( const row of rows ) {
				add( row.changes );
				for ( const cell of row.cells ) {
					if (
						cell.change &&
						( isMerged ||
							this.change( cell.change ).kind !== 'cell-merge' )
					) {
						add( [ cell.change ] );
					}
					visit( cell.blocks );
				}
			}
		};
		visitTable( table );
		return [ ...ids ];
	}

	// Layout: lists and quotes around the units.

	private layout( units: Unit[] ): Node[] {
		const nodes: Node[] = [];
		let run: TextUnit[] = [];
		let kind: 'list' | 'quote' | null = null;
		const flush = () => {
			if ( kind === 'list' ) {
				appendAll( nodes, this.listNodes( run ) );
			} else if ( kind === 'quote' ) {
				nodes.push( { kind: 'quote', children: run.map( unitNode ) } );
			}
			run = [];
			kind = null;
		};
		for ( const unit of units ) {
			const own =
				unit.type === 'text' ? containerOf( unit.format.accept ) : null;
			if ( own !== kind ) {
				flush();
			}
			if ( own ) {
				kind = own;
				run.push( unit as TextUnit );
			} else {
				nodes.push( unitNode( unit ) );
			}
		}
		flush();
		return nodes;
	}

	/*
	 * Nests list items. Removing an item removes the items below it, so where
	 * that would lose or move an item of the other state, that part of the
	 * list is replaced as a whole.
	 */
	private listNodes( units: TextUnit[] ): Node[] {
		const nodes: Node[] = [];
		const base = units.reduce(
			( least, unit ) => Math.min( least, levelOf( unit ) ),
			Infinity
		);
		// Parts that start at an outermost item both states have.
		const parts: TextUnit[][] = [];
		for ( const unit of units ) {
			if (
				! parts.length ||
				( unit.side === 'both' && levelOf( unit ) === base )
			) {
				parts.push( [] );
			}
			parts[ parts.length - 1 ].push( unit );
		}
		let open: TextUnit[] = [];
		const flush = () => {
			appendAll(
				nodes,
				nest( open ).flatMap( ( list ) => this.apart( list ) )
			);
			open = [];
		};
		for ( const part of parts ) {
			if (
				STATES.every( ( state ) => isStable( part, state ) ) &&
				this.goesWithParent( nest( part ) )
			) {
				appendAll( open, part );
				continue;
			}
			flush();
			const causes = [
				...new Set(
					[
						...new Set(
							part.flatMap(
								( {
									side,
									change,
									settled: own,
									link,
									group: all,
								} ) => [
									...( side === 'both' || ! change
										? []
										: [ [ change, ...own ], all ?? [] ] ),
									link?.ids ?? [],
								]
							)
						),
					].flatMap( ( ids ) => [ ...ids ] )
				),
			];
			const group = new Set( causes );
			const inGroup = ( changes: string[] ) =>
				changes.filter( ( id ) => group.has( id ) );
			const settled = [
				...new Set( [
					...causes,
					...part.flatMap( ( unit ) => unit.settled ),
				] ),
			];
			causes.forEach( ( id ) => this.join( causes[ 0 ], id ) );
			this.checkCombined( causes, part[ 0 ].key );
			for ( const { side, inlines, key } of part ) {
				if ( side === 'none' && inlines.length ) {
					this.loseTwice( key );
				}
			}
			// Text beside the list can be linked to it, by an author of its own.
			// Two authors at most, one for each version of the list.
			const byAuthor = new Map(
				part.flatMap( ( { link } ) =>
					link
						? [ ...link.ids ].map( ( id ): [ string, string ] => [
								this.change( id ).author,
								id,
							] )
						: []
				)
			);
			const leads = byAuthor.size
				? [ ...byAuthor.values() ]
				: [ causes[ 0 ] ];
			STATES.forEach( ( state, at ) => {
				const lead = leads[ at % leads.length ];
				appendAll(
					nodes,
					nest(
						part
							.filter(
								( { side } ) =>
									side === 'both' || side === state
							)
							.map( ( unit, index ) => ( {
								...unit,
								side: state,
								format: {
									accept: unit.format[ state ],
									reject: unit.format[ state ],
								},
								inlines: unit.inlines.filter(
									( { changes } ) =>
										! this.isGone(
											state,
											inGroup( changes )
										)
								),
								change: lead,
								group,
								// As one note names them all.
								settled: index ? [ lead ] : settled,
								versionOf: unit.versionOf ?? unit.key,
							} ) )
					)
				);
			} );
		}
		flush();
		return nodes;
	}

	// Whether two items come and go together.
	private isSameDecision( a: TextUnit, b: TextUnit ): boolean {
		return (
			a.side === b.side &&
			!! a.change &&
			!! b.change &&
			( this.isSameHand( a.change, b.change ) ||
				this.root( a.change ) === this.root( b.change ) ) &&
			( ! a.removal ||
				! b.removal ||
				this.isSameHand( a.removal, b.removal ) ||
				this.root( a.removal ) === this.root( b.removal ) )
		);
	}

	/*
	 * A list goes with its items only when it is added or removed as a whole.
	 * One that could lose its items one by one, and be left empty, becomes a
	 * list for each decision. An item holds one inner list only, so there the
	 * items are decided together.
	 */
	private apart( list: Node ): Node[] {
		const { children } = listWithItems( list );
		this.linkInner( children );
		const runs: Node[][] = [];
		for ( const item of children ) {
			const run = runs[ runs.length - 1 ];
			const unit = item.unit as TextUnit;
			if ( unit.side === 'both' ) {
				return [ list ];
			}
			if (
				run &&
				this.isSameDecision( run[ 0 ].unit as TextUnit, unit )
			) {
				run.push( item );
				// One note stands for the whole run.
				this.join(
					( run[ 0 ].unit as TextUnit ).change!,
					unit.change!
				);
			} else {
				runs.push( [ item ] );
			}
		}
		const withItems = ( node: Node, items: Node[] ): Node => {
			const [ first ] = node.children;
			return first.kind === 'spacer'
				? {
						...node,
						children: [
							{
								...first,
								children: [
									withItems( first.children[ 0 ], items ),
								],
							},
						],
					}
				: {
						...node,
						children: items,
						start:
							( items[ 0 ].unit as TextUnit ).format.accept.list!
								.start ?? node.start,
					};
		};
		return runs.map( ( items, at ) => ( {
			...withItems( list, items ),
			isContinued: {
				above: at > 0 || !! list.isContinued?.above,
				below: at < runs.length - 1 || !! list.isContinued?.below,
			},
		} ) );
	}

	private linkInner( items: Node[] ) {
		for ( const { unit, children } of items ) {
			const parent = unit as TextUnit;
			for ( const list of children ) {
				const inner = listWithItems( list ).children;
				const units = inner.map( ( item ) => item.unit as TextUnit );
				if ( parent.side !== 'both' || goesAway( units ) ) {
					const ids = [
						...( parent.side === 'both' ? [] : [ parent ] ),
						...units,
					].map( ( { change } ) => change! );
					ids.forEach( ( id ) => this.join( ids[ 0 ], id ) );
					this.checkCombined( ids, units[ 0 ].key );
				}
				this.linkInner( inner );
			}
		}
	}

	/*
	 * Whether what is nested in an added or removed item comes and goes with it
	 * whatever else is decided, and no list in an item can lose its last item
	 * to several decisions that differ in what they do.
	 */
	private goesWithParent( nodes: Node[], parent?: TextUnit ): boolean {
		return nodes.every( ( node ) => {
			const unit = node.unit as TextUnit | undefined;
			return (
				( ! unit ||
					! parent ||
					( unit.side === parent.side &&
						unit.side !== 'none' &&
						this.isSameHand( unit.change!, parent.change! ) ) ) &&
				( ! unit ||
					node.children.every( ( list ) => {
						const units = listWithItems( list ).children.map(
							( item ) => item.unit as TextUnit
						);
						return (
							! goesAway( units ) ||
							units.every(
								( { side } ) => side === units[ 0 ].side
							)
						);
					} ) ) &&
				this.goesWithParent(
					node.children,
					unit && unit.side !== 'both' ? unit : parent
				)
			);
		} );
	}

	// Blocks.

	/*
	 * Writes a node. `within` is the change of a list or quote that is added
	 * or removed as a whole: what its author did inside needs no marker.
	 */
	private emit( node: Node, within?: string ): Block[] {
		if ( node.kind === 'unit' ) {
			return node.unit!.type === 'table'
				? this.emitTable( node.unit as TableUnit )
				: this.emitText( node.unit as TextUnit, node.children, within );
		}
		const [ spacer ] = node.children;
		const isSpaced = spacer.kind === 'spacer';
		// A list goes with its last item, and a spacer with its list.
		const items = listWithItems( node ).children;
		// Text with a note of its own can only be linked to a note by its author.
		const lead = ( items.find(
			( { unit } ) => ( unit as TextUnit ).link
		) ?? items[ 0 ] )!.unit!;
		const isWhole =
			! within &&
			lead.type === 'text' &&
			lead.side !== 'both' &&
			items.every( ( { unit } ) =>
				this.isSameDecision( unit as TextUnit, lead )
			);
		const change = isWhole ? lead.change : within;
		const inner = isSpaced
			? [
					createBlock(
						'core/list-item',
						{ metadata: { docx: { spacer: true } } },
						{ content: '' },
						this.emit( spacer.children[ 0 ], change )
					),
				]
			: node.children.flatMap( ( child ) => this.emit( child, change ) );
		const { ordered } = node;
		let { start } = node;
		let open:
			Omit< ( typeof this.openNumbers )[ number ], 'block' > | undefined;
		if ( ordered && ! isSpaced ) {
			( { start = start, open } = this.numberOf(
				node.children.map( ( { unit } ) => unit as TextUnit )
			) );
		}
		for ( const { unit } of node.children ) {
			if (
				node.kind === 'list' &&
				! isSpaced &&
				( unit as TextUnit ).format.accept.list!.ordered !== ordered
			) {
				this.lose(
					'mixed-list',
					'Bullets and numbers at the same place inside a list item are shown as one kind of list.',
					unit!.key
				);
			}
		}
		const block =
			node.kind === 'quote'
				? createBlock( 'core/quote', {}, {}, inner )
				: createBlock(
						'core/list',
						{
							...( isSpaced
								? { ordered: true, type: 'none' }
								: {
										...( ordered && { ordered: true } ),
										...( ordered &&
											( open ||
												( start ?? 1 ) !== 1 ) && {
												start: open?.reject ?? start,
											} ),
									} ),
							...continuedStyle( node ),
						},
						{},
						inner
					);
		if ( open ) {
			this.openNumbers.push( { block, ...open } );
		}
		if ( isWhole ) {
			const own = allUnits( node ).flatMap( ( unit ) =>
				unit.group
					? unit.settled
					: [
							...unit.settled,
							...changesOf( unit ).filter(
								( id ) =>
									id === unit.change ||
									id === unit.removal ||
									this.isSettledBy( unit, id )
							),
						]
			);
			if ( lead.side === 'none' ) {
				this.markTwice( block, lead, own, allUnits( node ) );
			} else {
				const note = this.markStructural(
					block,
					lead.side === 'accept' ? 'insert' : 'remove',
					change!,
					own
				);
				allUnits( node ).forEach( ( unit ) =>
					this.linkNote( unit, note )
				);
			}
		}
		return [ block ];
	}

	private emitText(
		unit: TextUnit,
		children: Node[],
		within?: string
	): Block[] {
		this.stats.paragraphs++;
		const { side } = unit;
		const format =
			unit.format[
				side === 'reject' || side === 'both' || unit.formatChange
					? 'reject'
					: 'accept'
			];
		if ( format.align === 'justify' ) {
			this.lose(
				'justify',
				'Justified text is shown aligned to the start. The alignment is kept for export.',
				unit.key
			);
		}
		const { name, attrs } = blockOf( format );
		const notes = new BlockNotes();
		const settled: string[] = [];
		let block = this.specialBlock( unit );
		if ( block ) {
			this.collectComments( unit.inlines, notes );
			appendAll(
				settled,
				unit.inlines.flatMap( ( { changes } ) => changes )
			);
		} else {
			const runs = this.renderInlines( unit, notes, settled, name );
			block = createBlock(
				name,
				attrs,
				{ content: serializeRichText( protectSpaces( runs ) ) },
				children.flatMap( ( child ) => this.emit( child, within ) )
			);
		}
		block.attrs.metadata = { docx: { k: unit.key, h: '' } };
		if ( format.list ) {
			this.levels.set( block, format.list.level );
		}
		this.finishInline( block, notes );
		for ( const { note, change } of notes.inline.values() ) {
			if ( unit.link?.ids.has( change ) ) {
				this.linkNote( unit, note );
			}
		}
		if ( unit.versionOf ) {
			for ( const [ kindKey, { note } ] of notes.inline ) {
				addTo( this.copies, `${ unit.versionOf } ${ kindKey }`, note );
			}
		}
		if ( ! unit.change ) {
			return [ block ];
		}
		if ( side === 'both' ) {
			this.markAttributes( block, unit );
		} else if ( within ) {
			// It goes with its list.
		} else if ( side === 'none' ) {
			this.markTwice(
				block,
				unit,
				[ ...unit.settled, ...settled ],
				[ unit ]
			);
		} else {
			this.linkNote(
				unit,
				this.markStructural(
					block,
					side === 'accept' ? 'insert' : 'remove',
					unit.change,
					[ ...unit.settled, ...settled ]
				)
			);
		}
		if ( unit.formatChange ) {
			this.proposeFormat( block, unit, name );
		}
		return [ block ];
	}

	// Suggests the format of a paragraph that is itself added or removed.
	private proposeFormat( block: Block, unit: TextUnit, name: string ) {
		if ( block.name !== name ) {
			// A picture or page break has no such format.
			return;
		}
		const note = this.markAttributes( block, {
			...unit,
			change: unit.formatChange,
		} );
		if ( note ) {
			// The same mark can end two versions that share no text.
			addTo( this.copies, `format ${ unit.formatChange }`, note );
		}
	}

	// An image, page break or line that is a whole paragraph.
	private specialBlock( unit: TextUnit ): Block | null {
		const format = unit.format.accept;
		const [ inline, ...others ] = unit.inlines.filter(
			( { type, changes }, index ) =>
				type !== 'text' ||
				( ( unit.side === 'both' || unit.group ) && changes.length ) ||
				( unit.inlines[ index ] as { text: string } ).text.trim()
		);
		if (
			! inline ||
			others.length ||
			format.list ||
			format.heading ||
			unit.side === 'none' ||
			( unit.group &&
				inline.changes.some( ( id ) => ! unit.group!.has( id ) ) ) ||
			( unit.side === 'both' && ( unit.change || inline.changes.length ) )
		) {
			return null;
		}
		if ( inline.type === 'break' && inline.kind === 'page' ) {
			return createBlock( 'core/nextpage' );
		}
		if (
			inline.type === 'opaque' &&
			inline.element === 'horizontal-line'
		) {
			return createBlock( 'core/separator' );
		}
		const url =
			inline.type === 'image' && ! inline.format.href
				? this.imageUrl( inline, unit.key )
				: null;
		if ( ! url ) {
			return null;
		}
		const { widthPx, heightPx, alt } = ( inline as ImageInline ).image;
		const align = shownAlign( format );
		return createBlock(
			'core/image',
			{
				...( widthPx && { width: `${ Math.round( widthPx ) }px` } ),
				...( widthPx &&
					heightPx && { height: `${ Math.round( heightPx ) }px` } ),
				...( align && { align } ),
			},
			{ url, alt: alt ?? '' }
		);
	}

	private imageUrl( inline: ImageInline, key: string ): string | null {
		const { image } = inline;
		const { part } = image;
		// A picture can be tried, or shown, in several places.
		const isKnown = this.missingImages.has( image );
		const miss = ( code: string, message: string ) => {
			this.missingImages.add( image );
			if ( ! isKnown ) {
				this.lose( code, message, key );
			}
			return null;
		};
		if ( part && UNSUPPORTED_IMAGE.test( part ) ) {
			return miss(
				'image-format',
				'A picture is in a format browsers cannot show (EMF, WMF or TIFF). A placeholder stands in for it.'
			);
		}
		if ( part && this.doc.media[ part ] ) {
			return `docx-media:${ part }`;
		}
		if ( isLinkedPicture( inline ) ) {
			// Showing it would tell that host who reads the post. The notice of
			// the reader, `external-content`, names the host.
			return null;
		}
		return miss(
			'image-missing',
			'A picture is missing from the file. A placeholder stands in for it.'
		);
	}

	// An inline as a run with its formatting, or null when it does not show.
	private runOf(
		inline: Inline,
		format: TextFormat,
		key: string
	): Run | null {
		if ( format.href && ! isSafeLink( format.href ) ) {
			this.lose(
				'link',
				'A link WordPress does not allow is shown as plain text.',
				key
			);
		}
		const marks = formatElements( format ).map( ( { mark } ) => mark );
		const placeholder = (
			label: string,
			...classes: string[]
		): Run | null => {
			const text = cleanText( label ).replace( /\s+/g, ' ' ).trim();
			return text
				? {
						text,
						marks: [
							{
								tag: 'small',
								attrs: [
									[
										'class',
										[ PLACEHOLDER, ...classes ].join( ' ' ),
									],
								],
							},
						],
					}
				: null;
		};
		switch ( inline.type ) {
			case 'text':
				return { text: cleanText( inline.text ), marks };
			case 'tab':
				return { text: TAB, marks };
			case 'break':
				if ( inline.kind === 'line' ) {
					return { text: '\n', marks };
				}
				this.lose(
					'page-break',
					'A page or column break inside text is not shown.',
					key
				);
				return null;
			case 'opaque':
				if ( inline.element === 'w:checkBox' ) {
					return { text: inline.label, marks };
				}
				return placeholder( inline.label );
			case 'image': {
				const url = this.imageUrl( inline, key );
				const { widthPx, alt } = inline.image;
				if ( ! url ) {
					const name = alt?.trim() || 'Image';
					// The export takes each bracket of a linked one for a picture.
					return isLinkedPicture( inline )
						? placeholder(
								`[${ name
									.replaceAll( '[', '(' )
									.replaceAll( ']', ')' ) }]`,
								LINKED_PICTURE
							)
						: placeholder( `[${ name }]` );
				}
				const attrs: Mark[ 'attrs' ] = [
					[ 'src', url ],
					[ 'alt', alt ?? '' ],
				];
				if ( widthPx ) {
					attrs.unshift( [
						'style',
						`width: ${ Math.round( widthPx ) }px;`,
					] );
				}
				return { text: OBJECT, marks, object: { tag: 'img', attrs } };
			}
		}
		return null;
	}

	private collectComments( inlines: Inline[], notes: BlockNotes ): number[] {
		const ids = new Set< number >();
		for ( const id of inlines.flatMap( ( { comments } ) => comments ) ) {
			const note = this.commentNote( id );
			if ( note ) {
				ids.add( note );
				notes.comments.add( note );
			}
		}
		return [ ...ids ].sort( ( a, b ) => a - b );
	}

	/*
	 * The runs of a paragraph, with markers for what is still to decide.
	 * Changes the paragraph's own suggestion settles are added to `settled`.
	 */
	// Whether the paragraph's own suggestion settles a change to its text: one
	// by the same hand that does the same.
	private isSettledBy( unit: TextUnit, id: string ): boolean {
		const { side, change, removal, group } = unit;
		if ( side === 'both' || ! change ) {
			return false;
		}
		if ( group ) {
			return group.has( id );
		}
		const isAddition = this.isGone( 'reject', [ id ] );
		return (
			this.isSameHand(
				id,
				side === 'none' && ! isAddition ? removal! : change
			) &&
			( side === 'none' || ( side === 'accept' ) === isAddition )
		);
	}

	private renderInlines(
		unit: TextUnit,
		notes: BlockNotes,
		settled: string[],
		blockName: string
	): Run[] {
		const runs: Run[] = [];
		const isSettled = ( id: string ) => this.isSettledBy( unit, id );
		for ( const inline of unit.inlines ) {
			const comments = this.collectComments( [ inline ], notes ).map(
				commentMark
			);
			if (
				inline.type !== 'footnote' &&
				! this.runOf( inline, inline.format, unit.key )?.text
			) {
				// Nothing of it shows here, so a marker would have no text.
				appendAll( settled, inline.changes.filter( isSettled ) );
				continue;
			}
			const markers: Mark[] = [];
			for ( const id of new Set( inline.changes ) ) {
				const kind = this.isGone( 'reject', [ id ] ) ? 'add' : 'del';
				if ( isSettled( id ) ) {
					settled.push( id );
				} else {
					markers.push(
						this.inlineMarker( notes, id, kind, blockName )
					);
				}
			}
			const { format, formatChange } = inline;
			const delta =
				formatChange && formatDelta( formatChange.before, format );
			// New text has its formatting from the person who added it.
			const isOwnFormat =
				unit.side === 'accept' &&
				! unit.group &&
				this.change( formatChange?.change ?? unit.change! )?.author ===
					this.change( unit.change! )?.author;
			if ( delta && isOwnFormat ) {
				settled.push( formatChange!.change );
			} else if ( delta ) {
				markers.push(
					this.inlineMarker(
						notes,
						formatChange!.change,
						'format',
						blockName
					)
				);
			}
			const push = ( run: Run, extra: Mark[] = [] ) =>
				runs.push( {
					...run,
					marks: canonicalMarks( [
						...extra,
						...markers,
						...comments,
						...run.marks,
					] ),
				} );
			let run: Run | null;
			if ( inline.type === 'footnote' ) {
				run = this.footnoteRun( unit, inline, {
					format,
					notes,
					settled,
					blockName,
					push,
				} );
			} else {
				run = this.runOf( inline, format, unit.key );
			}
			if ( ! run?.text ) {
				continue;
			}
			if ( delta && ! isOwnFormat ) {
				const { change, before } = formatChange!;
				const old = formatElements( before ).map(
					( { mark } ) => mark
				);
				// The editor puts formats a change adds inside the others.
				const isKept = ( mark: Mark ) =>
					old.some(
						( other ) => markKey( other ) === markKey( mark )
					);
				run.marks = [
					...run.marks.filter( isKept ),
					...run.marks.filter( ( mark ) => ! isKept( mark ) ),
				];
				notes.inline
					.get( notes.keyOf( 'format', change ) )!
					.runs.push( {
						...delta,
						before: { ...run, marks: [ ...comments, ...old ] },
						after: { ...run, marks: [ ...comments, ...run.marks ] },
					} );
			}
			push( run );
		}
		return runs;
	}

	private inlineMarker(
		notes: BlockNotes,
		change: string,
		kind: InlineKind,
		blockName: string
	): Mark {
		const key = notes.keyOf( kind, change );
		const scope = notes.scopes.get( change );
		let entry = notes.inline.get( key );
		if ( ! entry ) {
			const note = this.suggestionNote( blockName, change );
			const attribute = notes.attribute;
			entry = { change, kind, note, attribute, scope, runs: [] };
			notes.inline.set( key, entry );
		}
		return suggestionMark(
			kind === 'replace' ? 'add' : kind,
			entry.note.id,
			this.authorId( entry.note.author ),
			kind === 'add' || kind === 'del' ? scope : undefined
		);
	}

	private suggestionNote( blockName: string, change: string ): NoteSpec {
		const { author, date, initials, wordIds, kind } = this.change( change );
		this.used.add( change );
		const note: NoteSpec = {
			id: this.notes.length + 1,
			kind: 'suggestion',
			author,
			...( date && { date } ),
			text: '',
			payload: { schemaVersion: 2, blockName, operations: [] },
			word: {
				changeIds: [ change ],
				wordIds: [ ...wordIds ],
				kind,
				author,
				...( initials && { initials } ),
				...( date && { date } ),
			},
		};
		this.notes.push( note );
		return note;
	}

	// Adds the changes a note settles besides its own.
	private settle( note: NoteSpec, changes: string[] ) {
		let hasOthers = false;
		const known = new Set( note.word.changeIds );
		for ( const id of new Set( changes ) ) {
			const change = this.change( id );
			if ( ! change || known.has( id ) ) {
				continue;
			}
			note.word.changeIds!.push( id );
			appendAll( note.word.wordIds, change.wordIds );
			this.used.add( id );
			hasOthers ||= change.author !== note.author;
		}
		if ( hasOthers ) {
			this.lose(
				'combined-authors',
				'Changes by several people to the same table, list or paragraph are decided together, under the name of one of them. The names are kept for export.'
			);
		}
	}

	// Writes the operations of a block's inline suggestions and links its notes.
	private finishInline( block: Block, notes: BlockNotes ) {
		const entries = [ ...notes.inline.values() ];
		for ( const { kind, note, attribute, scope, runs } of entries ) {
			note.payload!.operations.push( {
				type: 'inline-suggestion',
				attribute,
				suggestionType: kind,
				...( scope && { scope } ),
				...( kind === 'format' && {
					delta: mergeDelta( runs ),
					beforeHTML: serializeRichText(
						runs.map( ( { before } ) => before )
					),
					afterHTML: serializeRichText(
						runs.map( ( { after } ) => after )
					),
				} ),
			} );
		}
		this.link( block, [
			...entries.map( ( { note } ) => note.id ),
			...notes.comments,
		] );
	}

	// Links notes to a block, oldest first.
	private link( block: Block, ids: number[] ) {
		if ( ! ids.length ) {
			return;
		}
		const { noteId = [], ...rest } = block.attrs.metadata ?? {};
		block.attrs.metadata = {
			noteId: [ ...new Set< number >( [ ...noteId, ...ids ] ) ].sort(
				( a, b ) => a - b
			),
			...rest,
		};
	}

	// Puts a marker on a block, inside the one it has.
	private mark( block: Block, marker: Record< string, unknown > ) {
		const { docx, suggestion, ...rest } = block.attrs.metadata ?? {};
		if ( suggestion ) {
			suggestion.nested = [ ...( suggestion.nested ?? [] ), marker ];
			return;
		}
		block.attrs.metadata = {
			...rest,
			suggestion: marker,
			...( docx && { docx } ),
		};
	}

	// Suggests adding or removing a whole block.
	// Suggests a block that was added and removed again.
	private markTwice(
		block: Block,
		{ change, removal }: TextUnit,
		settled: string[],
		units: TextUnit[]
	) {
		// A change to its format goes with the paragraph that has it.
		const isAdded = ( id: string ) => ! this.isGone( 'accept', [ id ] );
		for ( const [ action, cause, own ] of [
			[ 'insert', change!, settled.filter( isAdded ) ],
			[ 'remove', removal!, settled.filter( ( id ) => ! isAdded( id ) ) ],
		] as const ) {
			const note = this.markStructural( block, action, cause, own );
			units.forEach( ( unit ) => this.linkNote( unit, note ) );
		}
	}

	/*
	 * Has a note decided with the others of the same key. A paragraph that was
	 * added and removed again has two such sets.
	 */
	private linkNote( { side, link }: TextUnit, note: NoteSpec ) {
		if ( ! link ) {
			return;
		}
		const isAdded = this.isGone(
			'reject',
			note.word.changeIds!.slice( 0, 1 )
		);
		// The editor links the notes of one author only.
		const key = [ link.key, side === 'none' && isAdded, note.author ];
		addTo( this.links, key.join( ' ' ), note );
	}

	private markStructural(
		block: Block,
		action: 'insert' | 'remove',
		change: string,
		settled: string[]
	): NoteSpec {
		const note = this.suggestionNote( block.name!, change );
		this.settle( note, settled );
		const operation: Record< string, unknown > = {
			type: action === 'insert' ? 'block-insert-after' : 'block-remove',
			blockName: block.name,
			...excerptOf( block ),
		};
		const marker: Record< string, unknown > = {
			type: action === 'insert' ? 'pending-insert' : 'pending-remove',
			authorId: this.authorId( note.author ),
			commentId: note.id,
		};
		note.payload!.operations.push( operation );
		this.mark( block, marker );
		this.link( block, [ note.id ] );
		this.grouped.push( { change, marker, operation } );
		return note;
	}

	// Suggests new attribute values.
	private proposeAttributes(
		block: Block,
		change: string,
		values: Array< { attribute: string; before: unknown; after: unknown } >,
		settled: string[] = []
	): NoteSpec | undefined {
		if ( ! values.length ) {
			return undefined;
		}
		const note = this.suggestionNote( block.name!, change );
		this.settle( note, settled );
		appendAll(
			note.payload!.operations,
			values.map( ( value ) => ( {
				type: 'attribute-set',
				...value,
			} ) )
		);
		this.mark( block, {
			type: 'pending-attributes',
			authorId: this.authorId( note.author ),
			after: Object.fromEntries(
				values.map( ( { attribute, after } ) => [ attribute, after ] )
			),
			commentId: note.id,
		} );
		this.link( block, [ note.id ] );
		return note;
	}

	// Suggests a paragraph's or heading's new level and alignment.
	private markAttributes(
		block: Block,
		{ change, format }: TextUnit
	): NoteSpec | undefined {
		const before = blockOf( format.reject ).attrs.style ?? null;
		const after = blockOf( format.accept ).attrs.style ?? null;
		return this.proposeAttributes( block, change!, [
			...( format.reject.heading !== format.accept.heading
				? [
						{
							attribute: 'level',
							before: format.reject.heading,
							after: format.accept.heading,
						},
					]
				: [] ),
			...( JSON.stringify( before ) !== JSON.stringify( after )
				? [ { attribute: 'style', before, after } ]
				: [] ),
		] );
	}

	// Links the notes of a change shown in several versions of a paragraph, so
	// that the editor decides them together.
	private linkCopies( importId: string ) {
		// A list has one note for all its items, which can each have a key.
		const sets: Array< Set< NoteSpec > > = [];
		const setOf = new Map< NoteSpec, Set< NoteSpec > >();
		for ( const notes of [
			...this.copies.values(),
			...this.links.values(),
		] ) {
			const set = new Set< NoteSpec >();
			sets.push( set );
			for ( const note of notes ) {
				for ( const other of setOf.get( note ) ?? [ note ] ) {
					set.add( other );
					setOf.set( other, set );
				}
			}
		}
		let count = 0;
		for ( const set of sets ) {
			const notes = [ ...set ].filter(
				( note ) => setOf.get( note ) === set
			);
			if ( notes.length > 1 ) {
				const copyOf = `c${ importId }-${ ++count }`;
				notes.forEach( ( note ) => ( note.payload!.copyOf = copyOf ) );
			}
		}
	}

	/** Writes the group on the suggestions that are decided together. */
	private writeGroups() {
		const members = new Map< string, typeof this.grouped >();
		for ( const entry of this.grouped ) {
			const root = this.root( entry.change );
			members.set( root, [ ...( members.get( root ) ?? [] ), entry ] );
		}
		for ( const [ root, entries ] of members ) {
			if ( entries.length > 1 ) {
				for ( const { marker, operation } of entries ) {
					marker.groupId = `g${ root }`;
					operation.groupId = `g${ root }`;
				}
			}
		}
	}

	// Tables.

	// Rows of a table in one state, with the spans they have there.
	private tableRows( table: Table, state: State | 'all' ) {
		interface Slot {
			cell: TableCell;
			/** A merged cell whose first row is gone leaves an empty one. */
			isEmpty: boolean;
			rowSpan: number;
			column: number;
		}
		const source =
			( state === 'reject' && table.formatChange?.before ) || table.rows;
		const isOut = ( ids: Array< string | undefined > ) =>
			state !== 'all' && this.isGone( state, ids );
		const gone = source.map(
			( { changes, movedBy } ) =>
				isOut( changes ) ||
				( !! movedBy?.length &&
					movedBy.every( ( id ) => isOut( [ id ] ) ) )
		);
		const rows: Array< { row: TableRow; slots: Slot[] } > = [];
		const covered = new Map< number, { left: number; span: number } >();
		let orphans: Array< { slot: Slot; to: number } > = [];
		source.forEach( ( row, at ) => {
			const slots: Slot[] = [];
			let column = 0;
			const skip = () => {
				let cover = covered.get( column );
				while ( cover && cover.left > 0 ) {
					cover.left--;
					column += cover.span;
					cover = covered.get( column );
				}
			};
			for ( const cell of row.cells ) {
				skip();
				const last = at + cell.rowSpan - 1;
				const rowSpan = gone
					.slice( at, last + 1 )
					.filter( ( isGone ) => ! isGone ).length;
				if ( cell.rowSpan > 1 ) {
					covered.set( column, {
						left: cell.rowSpan - 1,
						span: cell.colSpan,
					} );
				}
				const slot = { cell, isEmpty: gone[ at ], rowSpan, column };
				column += cell.colSpan;
				if ( isOut( [ cell.change ] ) ) {
					continue;
				}
				if ( ! gone[ at ] ) {
					slots.push( slot );
				} else if ( rowSpan > 0 ) {
					orphans.push( { slot, to: last } );
				}
			}
			skip();
			if ( gone[ at ] ) {
				return;
			}
			appendAll(
				slots,
				orphans
					.filter( ( { to } ) => at <= to )
					.map( ( { slot } ) => slot )
			);
			orphans = [];
			slots.sort( ( a, b ) => a.column - b.column );
			if ( slots.length ) {
				rows.push( { row, slots } );
			}
		} );
		return rows;
	}

	// A table's `head` and `body` in one state.
	private tableSections(
		table: Table,
		state: State,
		footnotes: Map< string, string > = new Map()
	): TableSections {
		return this.sectionsOf(
			this.tableRows( table, state ),
			( { blocks } ) => this.flatRuns( blocks, state, footnotes )
		);
	}

	// Rows as a table block's attributes.
	private sectionsOf(
		rows: ReturnType< Importer[ 'tableRows' ] >,
		runsOf: ( cell: TableCell, attribute: string, row: TableRow ) => Run[]
	): TableSections {
		let headers = rows.findIndex( ( { row } ) => ! row.header );
		const isSpanning = rows.some(
			( { slots }, index ) =>
				index < headers &&
				slots.some( ( { rowSpan } ) => index + rowSpan > headers )
		);
		if ( headers < 0 || isSpanning ) {
			headers = 0;
		}
		const pathOf = ( row: number, cell: number ) =>
			`${ row < headers ? 'head' : 'body' }.${
				row < headers ? row : row - headers
			}.cells.${ cell }.content`;
		const attributes = rows.map( ( { row, slots }, index ) => ( {
			cells: slots.map( ( { cell, isEmpty, rowSpan }, at ) => ( {
				content: isEmpty
					? ''
					: serializeRichText(
							protectSpaces(
								runsOf( cell, pathOf( index, at ), row )
							)
						),
				tag: ( index < headers ? 'th' : 'td' ) as 'th' | 'td',
				...( ( cell.align === 'center' || cell.align === 'right' ) && {
					align: cell.align,
				} ),
				...( cell.colSpan > 1 && { colspan: String( cell.colSpan ) } ),
				...( rowSpan > 1 && { rowspan: String( rowSpan ) } ),
			} ) ),
		} ) );
		return {
			head: attributes.slice( 0, headers ),
			body: attributes.slice( headers ),
		};
	}

	/*
	 * Blocks as one rich text value, in one state: a table cell or footnote
	 * holds text only, so its paragraphs become lines.
	 */
	private flatRuns(
		blocks: DocBlock[],
		state: State,
		footnotes: Map< string, string >
	): Run[] {
		const lines: Run[][] = [];
		let open: Run[] = [];
		let isFilled = false;
		const close = () => {
			if ( isFilled ) {
				lines.push( open );
			}
			open = [];
			isFilled = false;
		};
		for ( const block of blocks.map( standIn ) ) {
			if ( block.type === 'opaque' ) {
				close();
				continue;
			}
			if ( block.type === 'table' ) {
				const rows = this.tableRows( block, state );
				if ( ! rows.length ) {
					continue;
				}
				close();
				this.loseNestedTable( block );
				for ( const { slots } of rows ) {
					appendAll(
						lines,
						slots.map( ( { cell, isEmpty } ) =>
							isEmpty
								? []
								: this.flatRuns( cell.blocks, state, footnotes )
						)
					);
				}
				continue;
			}
			this.loseCellStructure( block, state );
			for ( const inline of block.inlines ) {
				if ( this.isGone( state, inline.changes ) ) {
					continue;
				}
				isFilled = true;
				const format =
					state === 'reject' && inline.formatChange
						? inline.formatChange.before
						: inline.format;
				const run =
					inline.type === 'footnote'
						? this.anchorRun( inline, format, state, { footnotes } )
						: this.runOf( inline, format, block.key );
				if ( run ) {
					open.push( run );
				}
			}
			if ( ! this.isGone( state, block.markChanges ) ) {
				isFilled = true;
				close();
			}
		}
		close();
		return lines.flatMap( ( line, index ) =>
			index ? [ { text: '\n', marks: [] }, ...line ] : line
		);
	}

	private loseCellLines( key: string ) {
		this.lose(
			'cell-lines',
			'Some paragraphs in a table cell can end up on the same line, or be divided in another place, if you accept some suggestions in the cell and reject others. Check the cell once you have decided them.',
			key
		);
	}

	private loseNestedTable( { key }: Table ) {
		this.lose(
			'nested-table',
			'A table inside a table cell or footnote is shown as text.',
			key
		);
	}

	private loseCellStructure( paragraph: Paragraph, state: State ) {
		const { heading, list } = this.formatIn( state, paragraph );
		if ( heading || list ) {
			this.lose(
				'cell-structure',
				'Lists and headings inside table cells and footnotes are shown as lines of text.',
				paragraph.key
			);
		}
	}

	/*
	 * The content of a table cell as the inlines of one paragraph, with what
	 * either state shows. A line break between two of its paragraphs is there
	 * in the states that have both, so it can carry a change of its own.
	 *
	 * Null when no single change says why a line break comes or goes, or when
	 * a table inside the cell has changes.
	 */
	private cellInlines( { blocks, key }: TableCell ): Inline[] | null {
		type Part = Pick< Paragraph, 'inlines' | 'markChanges' > & {
			/** Ends a line that has text; `blank` also makes an empty one. */
			ends?: 'open' | 'blank';
		};
		const parts: Part[] = [];
		const collect = ( from: DocBlock[] ): boolean =>
			from.map( standIn ).every( ( block ) => {
				if ( block.type === 'paragraph' ) {
					parts.push( block );
				} else if ( block.type === 'opaque' ) {
					parts.push( {
						inlines: [],
						markChanges: [],
						ends: 'open',
					} );
				} else if ( block.rows.length ) {
					if ( this.changesIn( block ).length ) {
						return false;
					}
					parts.push( {
						inlines: [],
						markChanges: [],
						ends: 'open',
					} );
					return this.tableRows( block, 'all' ).every(
						( { slots } ) =>
							slots.every( ( { cell } ) => {
								const { length } = parts;
								const isFine = collect( cell.blocks );
								if ( parts.length === length ) {
									parts.push( {
										inlines: [],
										markChanges: [],
										ends: 'blank',
									} );
								}
								return isFine;
							} )
					);
				}
				return true;
			} );
		if ( ! collect( blocks ) ) {
			return null;
		}

		const isGoneIn = (
			{ inlines, markChanges, ends }: Part,
			state: State
		) =>
			! ends &&
			this.isGone( state, markChanges ) &&
			inlines.every( ( { changes } ) => this.isGone( state, changes ) );
		const causeIn = ( from: Part[], state: State ) =>
			this.cause(
				[
					...from.flatMap( ( { markChanges } ) => markChanges ),
					...from
						.flatMap( ( { inlines } ) => inlines )
						.flatMap( ( { changes } ) => changes ),
				],
				state
			);
		const lineBreak = ( changes: string[] ): Inline => ( {
			type: 'break',
			kind: 'line',
			changes,
			format: {},
			comments: [],
		} );

		// Next to a line that stays, each of the others that comes or goes as
		// a whole has a break of its own, which is there whenever the line is.
		const lines = parts.filter( ( { ends } ) => ends !== 'open' );
		const changesOfLine = ( part: Part ) =>
			STATES.filter( ( state ) => isGoneIn( part, state ) ).map(
				( state ) => causeIn( [ part ], state )!
			);
		const anchor = lines.findLastIndex(
			( { ends, markChanges } ) =>
				!! ends ||
				! STATES.some( ( state ) => this.isGone( state, markChanges ) )
		);
		const isWhole = lines.every(
			( part ) =>
				part.ends ||
				STATES.every(
					( state ) =>
						isGoneIn( part, state ) ===
						this.isGone( state, part.markChanges )
				)
		);
		if ( isWhole && ( anchor >= 0 || lines.length === 2 ) ) {
			const isSplit = ( part: Part ) => {
				const causes = changesOfLine( part );
				return part.inlines.some(
					( { changes } ) =>
						! causes.every( ( id ) => changes.includes( id ) )
				);
			};
			// Text can stay when the end of its paragraph goes.
			if ( lines.some( isSplit ) ) {
				this.loseCellLines( key );
			}
			return lines.flatMap( ( part, at ) => {
				const changes = changesOfLine( part );
				if ( anchor < 0 ) {
					// Neither stays, so the break needs both.
					return at
						? part.inlines
						: [
								...part.inlines,
								lineBreak( [
									...changes,
									...changesOfLine( lines[ 1 ] ),
								] ),
							];
				}
				return [
					...( at > anchor ? [ lineBreak( changes ) ] : [] ),
					...part.inlines,
					...( at < anchor ? [ lineBreak( changes ) ] : [] ),
				];
			} );
		}

		// The lines there are without what is out, by index of the parts.
		const linesIn = ( isOut: ( changes: string[] ) => boolean ) => {
			const ranges: Array< { from: number; to: number } > = [];
			let from = -1;
			parts.forEach( ( { inlines, markChanges, ends }, at ) => {
				const isShown = inlines.some(
					( { changes } ) => ! isOut( changes )
				);
				const isEnd = ! isOut( markChanges );
				if ( from < 0 && ( isShown || ( ! ends && isEnd ) ) ) {
					from = at;
				}
				if ( from >= 0 && ( isEnd || at === parts.length - 1 ) ) {
					ranges.push( { from, to: at } );
					from = -1;
				}
				if ( ends === 'blank' ) {
					ranges.push( { from: at, to: at } );
				}
			} );
			return ranges;
		};
		// Where a line ends and the next begins.
		const breaksIn = ( state: State ) => {
			const ranges = linesIn( ( ids ) => this.isGone( state, ids ) );
			return ranges
				.slice( 1 )
				.map( ( range, index ) => [ ranges[ index ].to, range.from ] );
		};
		const breaks = new Map< number, Inline[] >();
		const addBreak = ( at: number, changes: string[] ) =>
			breaks.set( at, [
				...( breaks.get( at ) ?? [] ),
				lineBreak( changes ),
			] );
		const [ old, fresh ] = STATES.map( breaksIn );
		while ( old.length || fresh.length ) {
			const [ a, b ] = [ old[ 0 ], fresh[ 0 ] ];
			if ( a && b && a[ 0 ] < b[ 1 ] && b[ 0 ] < a[ 1 ] ) {
				addBreak( Math.max( a[ 0 ], b[ 0 ] ), [] );
				old.shift();
				fresh.shift();
				continue;
			}
			const isOld = ! b || ( a && a[ 0 ] < b[ 0 ] );
			const [ from, to ] = ( isOld ? old : fresh ).shift()!;
			const state = isOld ? 'accept' : 'reject';
			const near = parts.slice( from, to + 1 );
			const change = causeIn( near, state );
			if ( ! change ) {
				return null;
			}
			addBreak( from, [ change ] );
		}
		// A removed paragraph and an added one next to it are both there when
		// one is rejected and the other accepted, so that break has both.
		parts.slice( 1 ).forEach( ( next, at ) => {
			const pair = [ parts[ at ], next ];
			const states = pair.map( ( part ) =>
				STATES.find( ( state ) => isGoneIn( part, state ) )
			);
			if (
				breaks.has( at ) ||
				! states[ 0 ] ||
				! states[ 1 ] ||
				states[ 0 ] === states[ 1 ]
			) {
				return;
			}
			const causes = pair.map( ( part, index ) =>
				causeIn( [ part ], states[ index ]! )
			);
			if ( causes[ 0 ] && causes[ 1 ] ) {
				addBreak( at, causes as string[] );
			}
		} );
		// Tries what else can be decided: a break cannot always say when it is
		// there. Text with some that stays does not decide about its line.
		const ids = [
			...new Set(
				parts.flatMap( ( { inlines, markChanges } ) => [
					...markChanges,
					...( inlines.every( ( { changes } ) => changes.length )
						? inlines.flatMap( ( { changes } ) => changes )
						: [] ),
				] )
			),
		];
		const isRight = ( mix: number ) => {
			const isOut = ( changes: string[] ) =>
				changes.some( ( id ) => {
					const at = ids.indexOf( id );
					const isAccepted = Math.floor( mix / 2 ** at ) % 2 === 1;
					return (
						at >= 0 &&
						this.isGone( isAccepted ? 'accept' : 'reject', [ id ] )
					);
				} );
			const isShown = ( { inlines }: Part ) =>
				inlines.some( ( { changes } ) => ! isOut( changes ) );
			const expected = linesIn( isOut ).map( ( { from, to } ) =>
				parts
					.map( ( part, at ) =>
						at >= from && at <= to && isShown( part ) ? at : ''
					)
					.join( ' ' )
					.trim()
			);
			const actual = parts
				.map( ( part, at ) =>
					[
						isShown( part ) ? at : '',
						...( breaks.get( at ) ?? [] )
							.filter( ( { changes } ) => ! isOut( changes ) )
							.map( () => '|' ),
					].join( ' ' )
				)
				.join( ' ' )
				.split( '|' );
			const plain = ( found: string[] ) =>
				found
					.map( ( line ) => line.replace( /\s+/g, ' ' ).trim() )
					.filter( Boolean )
					.join( '|' );
			return plain( expected ) === plain( actual );
		};
		if (
			ids.length > MOST_TRIED ||
			Array.from( { length: 2 ** ids.length } ).some(
				( _, mix ) => ! isRight( mix )
			)
		) {
			this.loseCellLines( key );
		}
		return parts.flatMap( ( { inlines }, at ) => [
			...inlines,
			...( breaks.get( at ) ?? [] ),
		] );
	}

	/*
	 * A table whose cells carry the changes, each its own suggestion. Null
	 * when only the whole table can say what changes: its layout is different,
	 * or a merged cell spans rows that do not come and go together.
	 */
	private markedTable( unit: TableUnit ): Block | null {
		const { table } = unit;
		// What the suggestion for the whole table settles.
		const isSettled = ( id: string ) =>
			unit.side !== 'both' &&
			this.isSameHand( id, unit.change! ) &&
			this.isGone( unit.side === 'accept' ? 'reject' : 'accept', [ id ] );
		// Rows by several people are decided one by one; the table goes with
		// the last of them.
		const isWhole =
			unit.side !== 'both' &&
			table.rows.every( ( { changes } ) => changes.some( isSettled ) );
		const side = isWhole ? unit.side : 'both';
		const change = isWhole ? unit.change : undefined;
		if (
			table.formatChange?.before ||
			table.rows.some( ( { cells, changes, movedBy }, at ) =>
				cells.some( ( { rowSpan } ) =>
					table.rows
						.slice( at, at + rowSpan )
						.some(
							( row ) =>
								! isSameValue( row.changes, changes ) ||
								! isSameValue( row.movedBy, movedBy )
						)
				)
			)
		) {
			return null;
		}
		const settled: string[] = [];
		const inlines = new Map< TableCell, Inline[] >();
		for ( const cell of table.rows.flatMap( ( { cells } ) => cells ) ) {
			const content = this.cellInlines( cell );
			if ( ! content ) {
				return null;
			}
			inlines.set( cell, content );
		}

		const notes = new BlockNotes();
		const shown = this.tableRows( table, 'all' );
		const runs = new Map< TableCell, Run[] >();
		// Paths come from the layout, so it is worked out once without text.
		this.sectionsOf( shown, ( cell, attribute, row ) => {
			notes.attribute = attribute;
			notes.scopes.clear();
			for ( const [ ids, scope ] of [
				[ row.changes, 'row' ],
				[ [ cell.change ], 'cell' ],
			] as const ) {
				for ( const id of ids ) {
					if (
						! id ||
						! STATES.some( ( s ) => this.isGone( s, [ id ] ) )
					) {
						continue;
					}
					if ( isWhole && isSettled( id ) ) {
						settled.push( id );
					} else if ( ! notes.scopes.has( id ) ) {
						notes.scopes.set( id, scope );
					}
				}
			}
			const scoped = [ ...notes.scopes.keys() ];
			// A row emptied by moves goes with the last of its moved text.
			for ( const id of row.movedBy ?? [] ) {
				if ( ! notes.scopes.has( id ) ) {
					notes.scopes.set( id, 'row' );
				}
			}
			// The row or cell change that settles a change to the text.
			const settlerOf = ( id: string ) =>
				scoped.find(
					( host ) =>
						host !== id &&
						this.isSameHand( host, id ) &&
						this.isGone( 'reject', [ host ] ) ===
							this.isGone( 'reject', [ id ] )
				);
			const absorbed = new Map< string, string >();
			const own = inlines.get( cell )!.map( ( inline ) => ( {
				...inline,
				changes: [
					...scoped,
					...inline.changes.filter( ( id ) => {
						const host = scoped.includes( id )
							? undefined
							: settlerOf( id );
						if ( host ) {
							absorbed.set( id, host );
						}
						return ! host && ! scoped.includes( id );
					} ),
				],
			} ) );
			if ( scoped.length && startsWithEmptyCell( own ) ) {
				own.unshift( emptyCell( scoped ) );
			}
			const format = {};
			const content = this.renderInlines(
				{
					type: 'text',
					side,
					key: cell.key,
					format: { accept: format, reject: format },
					inlines: own,
					change,
					settled: [],
				},
				notes,
				settled,
				'core/table'
			);
			for ( const block of cell.blocks ) {
				if ( block.type === 'paragraph' ) {
					this.loseCellStructure(
						block,
						side === 'reject' ? 'reject' : 'accept'
					);
				} else if ( block.type === 'table' ) {
					this.loseNestedTable( block );
				}
			}
			runs.set( cell, content );
			for ( const [ id, host ] of absorbed ) {
				notes.absorbed.push( [ id, host ] );
			}
			return content;
		} );

		// Marks a row or cell that has no text its marks can stay on.
		const placeMark = (
			id: string,
			scope: SuggestionScope,
			cells: TableCell[],
			attribute: string
		) => {
			const kind = this.isGone( 'reject', [ id ] ) ? 'add' : 'del';
			const entry = notes.inline.get( notes.keyOf( kind, id ) );
			const isHeld = cells.some( ( cell ) =>
				runs.get( cell )!.some( ( { marks } ) => {
					const found = marks.map( suggestionOf );
					return (
						found.some(
							( mark ) => entry && mark?.id === entry.note.id
						) &&
						found.every(
							( mark ) =>
								! mark || mark.scope || mark.kind === 'format'
						)
					);
				} )
			);
			if ( isHeld ) {
				return;
			}
			const [ first ] = cells;
			const [ start, ...rest ] = runs.get( first )!;
			const isPlaced =
				start?.text === EMPTY_CELL &&
				start.marks.some( ( mark ) => suggestionOf( mark )?.scope );
			notes.attribute = attribute;
			notes.scopes = new Map( [ [ id, scope ] ] );
			const marker = this.inlineMarker( notes, id, kind, 'core/table' );
			runs.set( first, [
				{
					text: EMPTY_CELL,
					marks: canonicalMarks( [
						marker,
						...( isPlaced ? start.marks : [] ),
					] ),
				},
				...( isPlaced ? rest : runs.get( first )! ),
			] );
		};
		this.sectionsOf( shown, ( cell, attribute, row ) => {
			const isFirst = shown.some(
				( { slots } ) => slots[ 0 ].cell === cell
			);
			const mark = (
				ids: string[],
				scope: SuggestionScope,
				on: TableCell[]
			) =>
				ids
					.filter(
						( id ) =>
							! ( isWhole && isSettled( id ) ) &&
							STATES.some( ( state ) =>
								this.isGone( state, [ id ] )
							)
					)
					.forEach( ( id ) => placeMark( id, scope, on, attribute ) );
			if ( isFirst ) {
				const { slots } = shown.find( ( other ) => other.row === row )!;
				mark(
					row.changes,
					'row',
					slots.map( ( slot ) => slot.cell )
				);
			}
			mark( cell.change ? [ cell.change ] : [], 'cell', [ cell ] );
			return [];
		} );
		for ( const [ id, host ] of notes.absorbed ) {
			const kind = this.isGone( 'reject', [ host ] ) ? 'add' : 'del';
			this.settle( notes.inline.get( notes.keyOf( kind, host ) )!.note, [
				id,
			] );
		}

		const block = createBlock(
			'core/table',
			{},
			this.sectionsOf( shown, ( cell ) => runs.get( cell )! )
		);
		block.attrs.metadata = { docx: { k: unit.key, h: '' } };
		this.commentsIn( table, notes );
		this.finishInline( block, notes );
		if ( side !== 'both' ) {
			this.markStructural(
				block,
				side === 'accept' ? 'insert' : 'remove',
				change!,
				settled
			);
		}
		return block;
	}

	private emitTable( unit: TableUnit ): Block[] {
		const { table, side, change, settled } = unit;
		this.stats.tables++;
		if ( ! table.rows.length ) {
			return [];
		}
		const marked = side === 'none' ? null : this.markedTable( unit );
		if ( marked ) {
			return [ marked ];
		}
		const notes = new BlockNotes();
		this.commentsIn( table, notes );
		const create = ( sections: TableSections ) => {
			const block = createBlock( 'core/table', {}, sections );
			block.attrs.metadata = { docx: { k: unit.key, h: '' } };
			this.finishInline( block, notes );
			return block;
		};
		if ( ! change ) {
			return [ create( this.tableSections( table, 'accept' ) ) ];
		}
		if ( new Set( settled ).size > 1 ) {
			const names = new Set(
				settled.map( ( id ) => this.change( id ).author )
			);
			this.lose(
				'combined-table',
				`The tracked changes of a table with changed or merged cells are decided together. They are by ${ [
					...names,
				].join( ', ' ) }.`,
				table.key
			);
		}
		if ( side === 'none' ) {
			// Inserted and deleted again: show the rows, not what is in them.
			const removal = this.cause( settled, 'accept' );
			const rows = table.rows.map( ( row ) => ( {
				...row,
				changes: [],
				cells: row.cells.map( ( { change: _, ...cell } ) => cell ),
			} ) );
			if ( ! removal ) {
				return [];
			}
			const block = create(
				this.tableSections( { ...table, rows }, 'accept' )
			);
			this.markStructural(
				block,
				'insert',
				change,
				settled.filter( ( id ) => id !== removal )
			);
			this.markStructural( block, 'remove', removal, [] );
			return [ block ];
		}
		if ( side !== 'both' ) {
			const block = create( this.tableSections( table, side ) );
			this.markStructural(
				block,
				side === 'accept' ? 'insert' : 'remove',
				change,
				settled
			);
			return [ block ];
		}
		const footnotes = this.footnotes.length;
		const uses = new Map( this.footnoteUses );
		const anchors = new Map< string, string >();
		const before = this.tableSections( table, 'reject', anchors );
		const known = anchors.size;
		const after = this.tableSections( table, 'accept', anchors );
		const values = ( [ 'head', 'body' ] as const )
			.map( ( attribute ) => ( {
				attribute,
				before: before[ attribute ],
				after: after[ attribute ],
			} ) )
			.filter(
				( value ) =>
					JSON.stringify( value.before ) !==
					JSON.stringify( value.after )
			);
		if (
			anchors.size === known &&
			byteLength( JSON.stringify( values ) ) < PAYLOAD_LIMIT
		) {
			const block = create( before );
			this.proposeAttributes( block, change, values, settled );
			return [ block ];
		}
		// A proposal this large is refused, and one with a new footnote would
		// lose the note: replace the table instead.
		this.footnotes.length = footnotes;
		this.footnoteUses = uses;
		const old = create( this.tableSections( table, 'reject' ) );
		const fresh = create( this.tableSections( table, 'accept' ) );
		this.markStructural( old, 'remove', change, settled );
		this.markStructural( fresh, 'insert', change, settled );
		return [ old, fresh ];
	}

	private commentsIn( table: Table, notes: BlockNotes ) {
		for ( const { cells } of table.rows ) {
			for ( const block of cells.flatMap( ( { blocks } ) => blocks ) ) {
				if ( block.type === 'table' ) {
					this.commentsIn( block, notes );
				} else if ( block.type === 'paragraph' ) {
					this.collectComments( block.inlines, notes );
				}
			}
		}
	}

	// Footnotes.

	private footnoteBody( inline: FootnoteInline ): FootnoteBody | undefined {
		return this.doc.footnotes.find(
			( { id, noteType } ) =>
				id === inline.noteId && noteType === inline.noteType
		);
	}

	private footnoteChanges( inline: FootnoteInline ): string[] {
		const blocks = this.footnoteBody( inline )?.blocks ?? [];
		const cell = { key: '', blocks, colSpan: 1, rowSpan: 1 };
		return this.changesIn( {
			type: 'table',
			key: '',
			rows: [ { key: '', header: false, changes: [], cells: [ cell ] } ],
		} );
	}

	private footnoteContent( inline: FootnoteInline, state: State ): string {
		const body = this.footnoteBody( inline );
		return serializeRichText(
			protectSpaces(
				trimStart(
					this.flatRuns( body?.blocks ?? [], state, new Map() )
				)
			)
		);
	}

	/**
	 * Adds a footnote and returns its anchor.
	 *
	 * @param inline            Reference in the document.
	 * @param format            Its formatting.
	 * @param state             Which text the footnote gets.
	 * @param options
	 * @param options.footnotes Ids by content, for anchors that are the same
	 *                          footnote in two versions of a table.
	 * @param options.variant   Suffix of the id.
	 */
	private anchorRun(
		inline: FootnoteInline,
		format: TextFormat,
		state: State,
		{
			footnotes,
			variant = '',
		}: { footnotes?: Map< string, string >; variant?: string } = {}
	): Run {
		const content = this.footnoteContent( inline, state );
		const type = inline.noteType === 'endnote' ? 'e' : 'f';
		const base = `docx-fn-${ type }${ inline.noteId }${ variant }`.replace(
			/[^\w-]/g,
			'_'
		);
		const key = `${ base }:${ content }`;
		let id = footnotes?.get( key );
		if ( ! id ) {
			const uses = ( this.footnoteUses.get( base ) ?? 0 ) + 1;
			this.footnoteUses.set( base, uses );
			id = uses > 1 ? `${ base }-${ uses }` : base;
			footnotes?.set( key, id );
			this.footnotes.push( { id, content } );
		}
		const number =
			this.footnotes.findIndex( ( note ) => note.id === id ) + 1;
		return {
			text: OBJECT,
			marks: formatElements( { ...format, superscript: false } ).map(
				( { mark } ) => mark
			),
			object: {
				tag: 'sup',
				attrs: [
					[ 'data-fn', id ],
					[ 'class', 'fn' ],
				],
				inner: `<a href="#${ id }" id="${ id }-link">${ number }</a>`,
			},
		};
	}

	/*
	 * A footnote anchor. WordPress has no suggestions inside footnotes, so a
	 * note with tracked text is suggested as a replacement of its anchor.
	 */
	private footnoteRun(
		unit: TextUnit,
		inline: FootnoteInline,
		{
			format,
			notes,
			settled,
			blockName,
			push,
		}: {
			format: TextFormat;
			notes: BlockNotes;
			settled: string[];
			blockName: string;
			push: ( run: Run, extra?: Mark[] ) => void;
		}
	): Run | null {
		const changes = this.footnoteChanges( inline );
		if ( ! changes.length ) {
			return this.anchorRun( inline, format, 'accept' );
		}
		if ( unit.side !== 'both' && ! unit.group ) {
			appendAll( settled, changes );
			return this.anchorRun(
				inline,
				format,
				unit.side === 'reject' ? 'reject' : 'accept'
			);
		}
		const own = [ ...notes.inline.values() ].find(
			( { change, kind } ) =>
				kind !== 'format' && inline.changes.includes( change )
		);
		if ( own ) {
			// The anchor comes or goes, and its text with it.
			this.settle( own.note, changes );
			return this.anchorRun(
				inline,
				format,
				this.isGone( 'accept', inline.changes ) ? 'reject' : 'accept'
			);
		}
		if (
			this.footnoteContent( inline, 'reject' ) ===
			this.footnoteContent( inline, 'accept' )
		) {
			return this.anchorRun( inline, format, 'accept' );
		}
		const [ change ] = changes;
		const added = this.inlineMarker( notes, change, 'replace', blockName );
		const { note } = notes.inline.get( notes.keyOf( 'replace', change ) )!;
		this.settle( note, changes );
		push( this.anchorRun( inline, format, 'reject', { variant: '-r' } ), [
			suggestionMark( 'del', note.id, this.authorId( note.author ) ),
		] );
		push( this.anchorRun( inline, format, 'accept', { variant: '-a' } ), [
			added,
		] );
		return null;
	}

	// Comments.

	// The note of a comment's thread, created with its replies on first use.
	private commentNote( id: string ): number | null {
		this.threads ??= threadsOf( this.doc.comments );
		const thread = this.threads.get( id );
		if ( ! thread ) {
			return null;
		}
		const { root, replies } = thread;
		const known = this.commentNotes.get( root.id );
		if ( known ) {
			return known;
		}
		const create = ( source: DocxComment, parent?: number ) => {
			const { author, date, initials, text, resolved } = source;
			const note: NoteSpec = {
				id: this.notes.length + 1,
				...( parent && { parent } ),
				kind: 'comment',
				author,
				...( date && { date } ),
				text,
				...( resolved && { resolved: true } ),
				word: {
					wordIds: [ source.id ],
					author,
					...( initials && { initials } ),
					...( date && { date } ),
					commentId: source.id,
				},
			};
			this.notes.push( note );
			this.commentNotes.set( source.id, note.id );
			return note.id;
		};
		const parent = create( root );
		for ( const reply of replies ) {
			create( reply, parent );
		}
		return parent;
	}

	// Gives comments that cover no text a block.
	private placeComments( blocks: Block[] ) {
		const byKey = new Map< string, Block >();
		walkBlocks( blocks, ( block ) => {
			const key = block.attrs.metadata?.docx?.k;
			if ( key && ! byKey.has( key ) ) {
				byKey.set( key, block );
			}
		} );
		for ( const { id, startKey } of this.doc.comments ) {
			if ( this.commentNotes.has( id ) ) {
				continue;
			}
			let host: Block | undefined;
			let key = startKey ?? '';
			while ( key && ! host ) {
				host = byKey.get( key );
				key = key.slice( 0, Math.max( key.lastIndexOf( '/' ), 0 ) );
			}
			if ( ! host && startKey ) {
				this.lose(
					'comment-anchor',
					'A comment that is not attached to text in the body is shown on the first block.',
					startKey
				);
			}
			this.link( host ?? blocks[ 0 ], [ this.commentNote( id )! ] );
		}
	}

	/**
	 * Formatting changes to nothing the model has, such as the font: the
	 * reader reports them.
	 */
	private silentFormatChanges(): Set< string > {
		const silent = new Set< string >();
		const shown = new Set< string >();
		const check = (
			formatChange: { change: string; before: object } | undefined,
			format: object
		) => {
			if ( formatChange ) {
				( isSameValue( formatChange.before, format )
					? silent
					: shown
				).add( formatChange.change );
			}
		};
		const visit = ( blocks: DocBlock[] ) => {
			for ( const block of blocks ) {
				if ( block.type === 'paragraph' ) {
					// The reader reports a change to a number that is not shown.
					const { hiddenList, ...format } = block.format;
					const { formatChange } = block;
					check(
						formatChange && {
							...formatChange,
							before: {
								...formatChange.before,
								hiddenList: undefined,
							},
						},
						format
					);
					block.inlines.forEach( ( inline ) =>
						check( inline.formatChange, inline.format )
					);
				} else if ( block.type === 'table' ) {
					block.rows.forEach( ( { cells } ) =>
						cells.forEach( ( cell ) => visit( cell.blocks ) )
					);
				}
			}
		};
		visit( this.doc.blocks );
		this.doc.footnotes.forEach( ( { blocks } ) => visit( blocks ) );
		shown.forEach( ( id ) => silent.delete( id ) );
		// The reader reports a change to numbers that does not show.
		for ( const { id, kind } of Object.values( this.doc.changes ) ) {
			if ( kind === 'numbering' && ! shown.has( id ) ) {
				silent.add( id );
			}
		}
		return silent;
	}

	private reportUnusedChanges() {
		const silent = this.silentFormatChanges();
		for ( const { id, kind } of Object.values( this.doc.changes ) ) {
			if (
				! this.used.has( id ) &&
				! REPORTED_CHANGES.has( kind ) &&
				! silent.has( id )
			) {
				this.lose(
					...( UNUSED_CHANGES[ kind ] ?? [
						'hidden-change',
						'A tracked change with nothing to show in WordPress stays in the file.',
					] )
				);
			}
		}
	}
}

type InlineKind = 'add' | 'del' | 'format' | 'replace';

interface Delta {
	added: FormatDescriptor[];
	removed: FormatDescriptor[];
}

interface FormattedRun extends Delta {
	before: Run;
	after: Run;
}

/** The notes of one block while it is written. */
class BlockNotes {
	inline = new Map<
		string,
		{
			change: string;
			kind: InlineKind;
			note: NoteSpec;
			/** Path of the first text it marks. */
			attribute: string;
			scope?: SuggestionScope;
			/** What a formatting suggestion covers. */
			runs: FormattedRun[];
		}
	>();
	comments = new Set< number >();
	/** Path of the text being written. */
	attribute = 'content';
	/** Changes that add or remove the row or cell being written. */
	scopes = new Map< string, SuggestionScope >();
	/** Changes to text that go with the change to their row or cell. */
	absorbed: Array< [ string, string ] > = [];

	// A formatting suggestion counts offsets in one text, so it has only one.
	keyOf( kind: InlineKind, change: string ): string {
		return kind === 'format'
			? `${ kind }:${ this.attribute }:${ change }`
			: `${ kind }:${ change }`;
	}
}

// A part of the document whose text is missing, as a paragraph saying so.
function standIn( block: DocBlock ): DocBlock {
	return block.type === 'opaque' &&
		block.label &&
		( block.element === 'w:altChunk' || block.element === 'w:subDoc' )
		? {
				type: 'paragraph',
				key: block.key,
				format: {},
				inlines: [
					{
						type: 'opaque',
						element: block.element,
						label: block.label,
						changes: [],
						format: {},
						comments: [],
					},
				],
				markChanges: [],
			}
		: block;
}

// Stands in for the text of a cell that comes or goes and has none.
function emptyCell( changes: string[] ): Inline {
	return {
		type: 'text',
		text: EMPTY_CELL,
		changes,
		format: {},
		comments: [],
	};
}

// Whether a cell's own text could be taken for the stand-in.
function startsWithEmptyCell( [ first ]: Inline[] ): boolean {
	return first?.type === 'text' && first.text.startsWith( EMPTY_CELL );
}

// Whether a picture is on another computer, and only its address in the file.
function isLinkedPicture( { image }: ImageInline ): boolean {
	return !! image.externalUrl && hostOf( image.externalUrl ) !== undefined;
}

function sideOf( accept: boolean, reject: boolean ): Side {
	if ( accept && reject ) {
		return 'both';
	}
	if ( accept ) {
		return 'accept';
	}
	return reject ? 'reject' : 'none';
}

function unitNode( unit: Unit ): Node {
	return { kind: 'unit', unit, children: [] };
}

function allUnits( node: Node ): TextUnit[] {
	return [
		...( node.unit?.type === 'text' ? [ node.unit ] : [] ),
		...node.children.flatMap( allUnits ),
	];
}

function addTo< Key, Value >(
	map: Map< Key, Value[] >,
	key: Key,
	value: Value
) {
	const values = map.get( key );
	if ( values ) {
		values.push( value );
	} else {
		map.set( key, [ value ] );
	}
}

function changesOf( {
	change,
	removal,
	settled,
	inlines,
}: TextUnit ): string[] {
	return [
		...( change ? [ change ] : [] ),
		...( removal ? [ removal ] : [] ),
		...settled,
		...inlines.flatMap( ( inline ) => inline.changes ),
	];
}

function containerOf( format: ParagraphFormat ): 'list' | 'quote' | null {
	if ( format.heading ) {
		return null;
	}
	if ( format.list ) {
		return 'list';
	}
	return format.quote ? 'quote' : null;
}

function levelOf( unit: TextUnit ): number {
	return unit.format.accept.list!.level;
}

function shownAlign( {
	align,
}: ParagraphFormat ): 'center' | 'right' | undefined {
	return align === 'center' || align === 'right' ? align : undefined;
}

// Whether two formats make the same block, heading level and alignment aside.
function isSameKind( a: ParagraphFormat, b: ParagraphFormat ): boolean {
	const container = containerOf( a );
	return (
		! a.heading === ! b.heading &&
		container === containerOf( b ) &&
		( container !== 'list' ||
			( a.list!.level === b.list!.level &&
				a.list!.ordered === b.list!.ordered ) )
	);
}

function isSameFormat( a: ParagraphFormat, b: ParagraphFormat ): boolean {
	return (
		isSameKind( a, b ) &&
		a.heading === b.heading &&
		( containerOf( a ) === 'list' || shownAlign( a ) === shownAlign( b ) )
	);
}

function blockOf( format: ParagraphFormat ): {
	name: string;
	attrs: Record< string, any >;
} {
	const align = shownAlign( format );
	const style = align && { style: { typography: { textAlign: align } } };
	if ( format.heading ) {
		return {
			name: 'core/heading',
			attrs: {
				...( format.heading !== 2 && { level: format.heading } ),
				...style,
			},
		};
	}
	return format.list
		? { name: 'core/list-item', attrs: {} }
		: { name: 'core/paragraph', attrs: { ...style } };
}

/*
 * The thread of each comment, by its ID. Notes are one level deep: replies to
 * replies join the thread.
 */
function threadsOf( comments: DocxComment[] ) {
	const byId = new Map(
		comments.map( ( comment ) => [ comment.id, comment ] )
	);
	const rootOf = ( comment: DocxComment ): DocxComment => {
		const seen = new Set< DocxComment >();
		let at = comment;
		while ( at.parentId && byId.has( at.parentId ) && ! seen.has( at ) ) {
			seen.add( at );
			at = byId.get( at.parentId )!;
		}
		return at;
	};
	const replies = new Map< DocxComment, DocxComment[] >();
	const roots = comments.map( ( comment ) => {
		const root = rootOf( comment );
		if ( ! replies.has( root ) ) {
			replies.set( root, [] );
		}
		if ( comment !== root ) {
			replies.get( root )!.push( comment );
		}
		return [ comment.id, root ] as const;
	} );
	return new Map(
		roots.map( ( [ id, root ] ) => [
			id,
			{ root, replies: replies.get( root )! },
		] )
	);
}

// The list a paragraph has a number in, also where the number is not shown.
function numberingOf( {
	list,
	hiddenList,
}: ParagraphFormat ): ParagraphFormat[ 'list' ] {
	return list ?? hiddenList;
}

// Whether the reader counted an item: it gives no number to one it left out.
function isCounted( format: ParagraphFormat ): boolean {
	const list = numberingOf( format );
	return !! list && ( ! list.ordered || list.start !== undefined );
}

// Closes the gap to the next part of the same list.
function continuedStyle( { isContinued }: Node ) {
	if ( ! isContinued?.above && ! isContinued?.below ) {
		return {};
	}
	const margin = {
		...( isContinued.above && { top: '0' } ),
		...( isContinued.below && { bottom: '0' } ),
	};
	return { style: { spacing: { margin } } };
}

// Whether a list has no item that stays whatever is decided.
function goesAway( units: TextUnit[] ): boolean {
	return units.every( ( { side } ) => side !== 'both' );
}

// The list, or the one its spacer holds.
function listWithItems( list: Node ): Node {
	const [ first ] = list.children;
	return first.kind === 'spacer'
		? listWithItems( first.children[ 0 ] )
		: list;
}

/*
 * Nests list items at their own level. A spacer fills each level the document
 * skips. Its list has no markers, so an item that needs one cannot join it.
 * That item starts another list at the top, with spacers above it, and so do
 * the outer items after it.
 */
function nest( units: TextUnit[] ): Node[] {
	// A nested list holds every item below its parent, whatever their
	// numbering: with two lists in an item, the editor adds the white space
	// between them to the item's text on every save.
	const lists: Array< { base: number; list: Node; isNext: boolean } > = [];
	let previous: string | undefined;
	let stack: Array< { level: number; item: Node } > = [];
	for ( const unit of units ) {
		const { level, ordered, numId, start } = unit.format.accept.list!;
		const listOf = ( item: Node ): Node => ( {
			kind: 'list',
			children: [ item ],
			ordered,
			numId,
			start,
		} );
		const item = unitNode( unit );
		const last = lists[ lists.length - 1 ];
		const isNext = !! last && previous === numId;
		previous = numId;
		while ( stack.length && stack[ stack.length - 1 ].level >= level ) {
			stack.pop();
		}
		if (
			level === last?.base &&
			last.list.ordered === ordered &&
			( ! ordered ||
				( last.list.numId === numId &&
					! ( start === 1 && unit.side === 'both' ) ) )
		) {
			last.list.children.push( item );
			last.list.start ??= start;
			stack = [ { level, item } ];
			continue;
		}
		const [ beside ] = stack[ stack.length - 1 ]?.item.children ?? [];
		const isBesideSpacer = beside?.children[ 0 ].kind === 'spacer';
		if ( ! last || level <= last.base || isBesideSpacer ) {
			lists.push( {
				base: level,
				list: listOf( item ),
				isNext: isNext && level !== last.base,
			} );
			stack = [ { level, item } ];
			continue;
		}
		let parent = stack[ stack.length - 1 ];
		const [ siblings ] = parent.item.children;
		if ( siblings ) {
			const list = listWithItems( siblings );
			list.children.push( item );
			list.start ??= start;
			parent.item.children = [ list ];
		} else {
			while ( parent.level < level - 1 ) {
				const spacer: Node = { kind: 'spacer', children: [] };
				parent.item.children.push( {
					kind: 'list',
					children: [ spacer ],
				} );
				parent = { level: parent.level + 1, item: spacer };
				stack.push( parent );
			}
			parent.item.children.push( listOf( item ) );
		}
		stack.push( { level, item } );
	}
	return lists.map( ( { base, list, isNext }, at ) => {
		for ( let level = 0; level < base; level++ ) {
			list = {
				kind: 'list',
				children: [ { kind: 'spacer', children: [ list ] } ],
			};
		}
		list.isContinued = {
			above: isNext,
			below: !! lists[ at + 1 ]?.isNext,
		};
		return list;
	} );
}

/*
 * Whether nesting all items and then taking away those of the other state
 * leaves the items, at the depths, that nesting only this state's gives.
 */
function isStable( units: TextUnit[], state: State ): boolean {
	const isIn = ( { side }: TextUnit ) => side === 'both' || side === state;
	const read = ( nodes: Node[] ): number[] =>
		nodes.flatMap( ( { children } ) =>
			children.flatMap( ( item ) => {
				if ( item.kind === 'spacer' ) {
					return read( item.children );
				}
				const unit = item.unit as TextUnit;
				return isIn( unit )
					? [ units.indexOf( unit ), ...read( item.children ) ]
					: [];
			} )
		);
	return (
		read( nest( units ) ).join() ===
		read( nest( units.filter( isIn ) ) ).join()
	);
}

// The formats a change adds and removes, or null when none of them shows.
function formatDelta( before: TextFormat, after: TextFormat ): Delta | null {
	const old = formatElements( before );
	const now = formatElements( after );
	const missingIn = ( from: typeof old, other: typeof old ) =>
		from
			.filter(
				( { mark } ) =>
					! other.some(
						( element ) =>
							markKey( element.mark ) === markKey( mark )
					)
			)
			.map( ( { descriptor } ) => descriptor );
	const added = missingIn( now, old );
	const removed = missingIn( old, now );
	return added.length || removed.length ? { added, removed } : null;
}

// The payload's `delta`: what each stretch of the marked text changes.
function mergeDelta( runs: FormattedRun[] ) {
	const delta: Array< Delta & { offset: number; length: number } > = [];
	let offset = 0;
	for ( const { added, removed, after } of runs ) {
		const { length } = after.text;
		const last = delta[ delta.length - 1 ];
		if (
			last &&
			JSON.stringify( [ last.added, last.removed ] ) ===
				JSON.stringify( [ added, removed ] )
		) {
			last.length += length;
		} else {
			delta.push( { offset, length, added, removed } );
		}
		offset += length;
	}
	return delta;
}

// Text without what HTML or rich text would change by itself.
function cleanText( text: string ): string {
	return (
		text
			.replace( /[\r\n\t]/g, ' ' )
			// Control characters, and the ones rich text uses internally.
			.replace( /[\u0000-\u001F\uFFFC\uFEFF]/g, '' )
	);
}

// Drops the space Word puts between a footnote's number and its text.
function trimStart( [ first, ...rest ]: Run[] ): Run[] {
	if ( ! first ) {
		return [];
	}
	if ( first.object || ! /^\s/.test( first.text ) ) {
		return [ first, ...rest ];
	}
	const text = first.text.trimStart();
	return text ? [ { ...first, text }, ...rest ] : trimStart( rest );
}

function isSameValue( a: unknown, b: unknown ): boolean {
	if ( ! a || ! b || typeof a !== 'object' || typeof b !== 'object' ) {
		return a === b;
	}
	const [ left, right ] = [ a, b ] as Array< Record< string, unknown > >;
	return [ ...Object.keys( left ), ...Object.keys( right ) ].every( ( key ) =>
		isSameValue( left[ key ], right[ key ] )
	);
}

function byteLength( text: string ): number {
	return new TextEncoder().encode( text ).length;
}
