/**
 * Post content back to Word: the original package, with what changed in
 * WordPress patched in.
 *
 * Decisions are applied to the original XML first. An import of the result
 * then shows which blocks were edited by hand, and only their paragraphs and
 * tables are written anew.
 */
import { appendAll } from './append-all.ts';
import { sourcedAttributes } from './blocks.ts';
import { diff, diffWords, longestIncreasing } from './diff.ts';
import {
	commentNoteOf,
	formatOf,
	hasClass,
	parseRichText,
	PLACEHOLDER,
	suggestionMark,
	suggestionOf,
} from './html.ts';
import type { InlineObject } from './html.ts';
import { readDocxWithSource } from './read.ts';
import { Styles } from './read-styles.ts';
import { OpcPackage, openPackage, writePackage } from './zip.ts';
import type { SourceIndex } from './read.ts';
import { toWordPress } from './to-wordpress.ts';
import type {
	Change,
	ChangeKind,
	DocBlock,
	DocxDocument,
	Loss,
	NoteSpec,
	Paragraph,
	Table,
	TextFormat,
	WordPressExportInput,
	WordPressImport,
} from './types.ts';
import { authorAttributes, CommentWriter } from './write-comments.ts';
import { pairNotes, readDecisions, tiedTo } from './write-decisions.ts';
import { flatten, notesIn, withoutFormats } from './write-leaves.ts';
import type { Leaf, Marker } from './write-leaves.ts';
import {
	editedPictureXml,
	FootnoteWriter,
	pictureXml,
	relationAttribute,
	withOwnPictures,
} from './write-objects.ts';
import { joinSource } from './write-joined.ts';
import { forgetRoots, applySplices, PackageWriter } from './write-package.ts';
import type { Splice } from './write-package.ts';
import { ParagraphWriter } from './write-paragraphs.ts';
import {
	dropBrokenFields,
	placeFragments,
	freeEditedFields,
	repairFields,
} from './write-pairs.ts';
import { repairRanges } from './write-ranges.ts';
import { resolveChanges } from './write-resolve.ts';
import type { Decision } from './write-resolve.ts';
import {
	keyOf,
	formerText,
	noteKey,
	Originals,
	pictureOf,
	tokensOf,
	writeRuns,
} from './write-runs.ts';
import type {
	BaseParagraph,
	FormerText,
	RunContext,
	Status,
	Token,
} from './write-runs.ts';
import type { FormerRow, Sections } from './write-tables.ts';
import {
	editLines,
	formerRowsOf,
	NONE,
	plain,
	rowsKept,
	rowsLeft,
	sameButBlanks,
	tableElements,
	TableWriter,
	textsOf,
	isClosed,
	keepTablesApart,
	markChangesOf,
} from './write-tables.ts';
import { census, censusNotice, rewrittenNotice } from './write-census.ts';
import { newPackage } from './write-templates.ts';
import { compareExport, quoted } from './write-verify.ts';
import type { Difference } from './write-verify.ts';
import { ListNumbering, renumber } from './write-numbers.ts';
import { unwrittenSettings } from './write-settings.ts';
import {
	attr,
	child,
	childElements,
	descendants,
	encodeXml,
	escapeAttribute,
	escapeText,
	textContent,
	XmlError,
} from './xml.ts';
import type { XmlElement } from './xml.ts';
import { newProblems, validatePackage } from './write-validate.ts';
import { addTo } from './write-lists.ts';
import { LinkRules } from './write-links.ts';
import { embeddedFiles, externalNotice, externalParts } from './external.ts';

export interface WordPressExport {
	bytes: Uint8Array;
	losses: Loss[];
}

/** An export that failed, with a sentence for the user. */
export class ExportError extends Error {
	code = 'export-failed';
	constructor( message: string, cause?: unknown ) {
		super( message, { cause } );
		this.name = 'ExportError';
	}
}

/**
 * Writes a post as a Word file, into the one it came from if there is one.
 *
 * @param  input             The post.
 * @param  options
 * @param  options.isChecked Whether the file is compared with the original at the end.
 * @throws {ExportError} When the result would not be a sound Word file.
 */
export function fromWordPress(
	input: WordPressExportInput,
	{ isChecked = true } = {}
): WordPressExport {
	let result: WordPressExport;
	try {
		result = closest( input, isChecked );
	} catch ( error ) {
		if ( error instanceof XmlError ) {
			throw new ExportError(
				'The Word file this post came from is damaged, so your changes cannot be written into it. Open it in Word, save it, and import it again.',
				error
			);
		}
		throw error;
	} finally {
		forgetRoots();
	}
	const { bytes } = result;
	if ( bytes !== input.source ) {
		const problems = input.source
			? newProblems( input.source, bytes )
			: validatePackage( bytes );
		if ( problems.length ) {
			throw new ExportError(
				'The Word file would have faults that Word may not open, so it was not made. Your post is not changed.',
				problems
			);
		}
	}
	return result;
}

/**
 * Exports, and checks the result against the post. A suggestion of which only
 * some was decided can tie paragraphs together that the post shows apart. Then
 * the suggestions around these are written again from what the post shows.
 * @param input
 * @param isChecked
 */
function closest(
	input: WordPressExportInput,
	isChecked: boolean
): WordPressExport {
	const files = new Files();
	const isSound = ( { bytes }: WordPressExport ) =>
		! newProblems( input.source ?? bytes, bytes ).length;
	const attempt = (
		ties: Ties,
		places?: number[],
		reach?: number,
		spares?: Spares
	) => {
		const exporter = new Exporter(
			input,
			files,
			ties,
			places,
			reach,
			spares
		);
		const written = exporter.run();
		const { difference, isPatched, isSpared } = exporter;
		return {
			written,
			difference,
			isPatched,
			isSpared,
			check: () => exporter.check( written.bytes ),
		};
	};
	let best: ReturnType< typeof attempt > | undefined;
	let failure: unknown;
	// The fewer paragraphs are written as one, the more stays as it was.
	for ( const [ ties, spares ] of [
		[ 'none', 'own' ],
		[ 'none', 'lent' ],
		[ 'none', undefined ],
		[ 'suggestions', undefined ],
		[ 'marks', undefined ],
	] as const ) {
		if ( best && ties === 'none' && ! best.isSpared ) {
			continue;
		}
		try {
			const next = attempt( ties, undefined, undefined, spares );
			if (
				! best ||
				! isSound( best.written ) ||
				distanceOf( next.difference ) < distanceOf( best.difference )
			) {
				best = next;
			}
		} catch ( error ) {
			failure = error;
			continue;
		}
		if (
			! best.isPatched ||
			( ! best.difference && isSound( best.written ) )
		) {
			break;
		}
	}
	if ( ! best ) {
		throw failure;
	}
	const { places } = best.difference ?? {};
	// Text can come from the paragraph before or after, too.
	for ( const reach of places ? [ 0, 1, 3 ] : [] ) {
		let next: typeof best;
		try {
			next = attempt( 'marks', places, reach );
		} catch {
			continue;
		}
		if (
			distanceOf( next.difference ) < distanceOf( best.difference ) &&
			isSound( next.written )
		) {
			best = next;
		}
		if ( ! best.difference ) {
			break;
		}
	}
	if ( isChecked ) {
		best.written.losses.push( ...best.check() );
	}
	return best.written;
}

/**
 * Which paragraphs are written as one when one of them changes: none, those a
 * suggestion splits or merges, or all whose marks have changes.
 */
type Ties = 'none' | 'suggestions' | 'marks';

/**
 * Which marks between paragraphs stay as they are when others come between:
 * those nothing changes for, or also those a new paragraph can take over.
 */
type Spares = 'own' | 'lent';

/** Files that were read, so that trying again does not read them again. */
class Files {
	private known: Array< {
		bytes: Uint8Array;
		file: ReturnType< typeof readDocxWithSource > & {
			imported: WordPressImport;
		};
	} > = [];

	read( bytes: Uint8Array ) {
		let own = this.known.find(
			( item ) =>
				item.bytes === bytes ||
				( item.bytes.length === bytes.length &&
					item.bytes.every( ( byte, i ) => byte === bytes[ i ] ) )
		);
		if ( ! own ) {
			const { doc, index } = readDocxWithSource( bytes );
			own = {
				bytes,
				file: { doc, index, imported: toWordPress( doc ) },
			};
			this.known.push( own );
		}
		const { file } = own;
		// The parts are replaced while a file is written.
		const copy = new OpcPackage( new Map( file.index.package.parts ) );
		copy.damaged = file.index.package.damaged;
		return { ...file, index: { ...file.index, package: copy } };
	}
}

/**
 * Levels of headings with a style that is bold.
 * @param index
 */
function boldHeadings( index: SourceIndex ): Set< number > {
	const rootOfPart = ( kind: string ) =>
		index.parts[ index.partOf[ kind ] ?? '' ]?.root;
	const styles = new Styles(
		rootOfPart( 'styles' ),
		rootOfPart( 'numbering' )
	);
	const levels = new Set< number >();
	for ( const node of index.nodes.values() ) {
		if ( node.tag !== 'w:p' ) {
			continue;
		}
		const now = child( node, 'w:pPr' );
		const before = child( child( now, 'w:pPrChange' ), 'w:pPr' );
		for ( const pPr of before ? [ now, before ] : [ now ] ) {
			const { heading, styleId } = styles.paragraph( pPr );
			if (
				heading &&
				styles.text( undefined, { styleId } ).format.bold
			) {
				levels.add( heading );
			}
		}
	}
	return levels;
}

const distanceOf = ( difference: Difference | undefined ) =>
	( difference?.count ?? 0 ) +
	( difference?.code === 'export-differs' ? 1e6 : 0 );

/**
 * Number of moves, by author, date and side.
 * @param doc
 */
function movesOf( doc: DocxDocument ): Map< string, number > {
	const moves = new Map< string, number >();
	for ( const { kind, author, date } of Object.values( doc.changes ) ) {
		if ( kind === 'move-from' || kind === 'move-to' ) {
			const key = `${ kind }\n${ author }\n${ date ?? '' }`;
			moves.set( key, ( moves.get( key ) ?? 0 ) + 1 );
		}
	}
	return moves;
}

/**
 * Targets of the relationships of the main part, none if they are damaged.
 * @param index
 */
function targetsOf( index: SourceIndex ): Map< string, string > {
	try {
		return new Map(
			[ ...index.package.relationships( index.documentPart ) ].map(
				( [ id, { target } ] ) => [ id, target ]
			)
		);
	} catch {
		return new Map();
	}
}

function newSource( title = '' ): Uint8Array {
	const parts = newPackage();
	if ( title ) {
		parts[ '[Content_Types].xml' ] = parts[ '[Content_Types].xml' ].replace(
			'</Types>',
			'<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'
		);
		parts[ '_rels/.rels' ] = parts[ '_rels/.rels' ].replace(
			'</Relationships>',
			'<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'
		);
		parts[ 'docProps/core.xml' ] =
			`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${ escapeText(
				title
			) }</dc:title></cp:coreProperties>`;
	}
	const pkg = openPackage( EMPTY_ZIP );
	for ( const [ name, text ] of Object.entries( parts ) ) {
		pkg.set( name, encodeXml( text ) );
	}
	return writePackage( pkg );
}

/** End record of an archive without files. */
const EMPTY_ZIP = new Uint8Array( 22 );
EMPTY_ZIP.set( [ 0x50, 0x4b, 5, 6 ] );

/** What to call a change in the report. */
const CHANGE_NAMES: Partial< Record< ChangeKind, string > > = {
	insert: 'hidden insertion',
	delete: 'hidden deletion',
	'move-from': 'hidden move',
	'move-to': 'hidden move',
	format: 'text formatting change',
	'paragraph-format': 'paragraph formatting change',
	'paragraph-insert': 'hidden paragraph insertion',
	'paragraph-delete': 'hidden paragraph deletion',
	'table-format': 'table formatting change',
	'row-insert': 'table row insertion',
	'row-delete': 'table row deletion',
	'cell-insert': 'table cell insertion',
	'cell-delete': 'table cell deletion',
	'section-format': 'page setup change',
	'cell-merge': 'cell merge',
	numbering: 'numbering change',
};

/** Consecutive paragraphs that share tracked marks, or one table. */
interface Segment {
	kind: 'text' | 'table';
	elements: XmlElement[];
	/** The paragraphs as one, if they run on in each other. */
	joined?: XmlElement;
	/** What an import shows for it. */
	leaves: Leaf[];
	/** One paragraph shown as one block. */
	isSimple: boolean;
	table?: Table;
	/** A label for something WordPress cannot show. */
	isOpaque?: boolean;
	/** Key of the embedded file its blocks are from. */
	chunk?: string;
	/** Paragraphs whose marks have changes that run on in the next one. */
	group?: Paragraph[];
}

/** Leaves of the post, by the segment they belong to. */
interface Item {
	leaves: Leaf[];
	segment?: number;
	state: 'same' | 'edited' | 'moved' | 'new';
	/** Whether its paragraph gets the mark of its own block. */
	isRemarked?: boolean;
	/** The block after it, if its mark has the suggestions of that one. */
	carries?: Leaf;
	/** Changes on the mark before it, which no longer has them. */
	lent?: XmlElement[];
	/** Changes for its mark that mean nothing there. */
	idle?: XmlElement[];
}

/** The source at one point: as opened, or with changes resolved. */
interface State {
	bytes: Uint8Array;
	doc: DocxDocument;
	index: SourceIndex;
	imported: WordPressImport;
	leaves: Leaf[];
}

class Exporter {
	private input: WordPressExportInput;
	private notes: Map< number, NoteSpec >;
	private losses = new Map< string, Loss >();
	private after: Leaf[];
	/** What the import of the file showed, before any decision. */
	private shown: Leaf[] = [];
	/** The keys of the post's blocks in it. */
	private shownKeys: Array< string | undefined > = [];
	private importedContent: string;
	private links: LinkRules;
	private numbering!: ListNumbering;
	/** The main document as the file had it, before any decision. */
	private original: string;
	private state: State;
	/** Which note of the post stands for a change of the original, by change. */
	private noteOfChange = new Map< string, string >();
	/** One change can have several notes: the first of them, by each. */
	private firstNotes = new Map< string, string >();
	private originals = new Map< string, string[] >();
	private importedNotes = new Map< string, NoteSpec >();

	private segments: Segment[] = [];
	private items: Item[] = [];
	private paragraphs = new Map< string, Paragraph >();

	private writer!: PackageWriter;
	private comments!: CommentWriter;
	private footnotes!: FootnoteWriter;
	private pens = new Map< string, ParagraphWriter >();
	/** Changes somebody decided. */
	private decided = new Set< string >();
	/** Their elements, in the file as opened. */
	private decidedNodes = new Map< XmlElement, Decision >();
	private opened: State;
	/** The file once they are resolved. */
	private undecided!: {
		doc: DocxDocument;
		index: SourceIndex;
		leaves: Leaf[];
		marks: Change[];
		root: XmlElement;
		/** Targets of the relationships of the main part. */
		relations: Map< string, string >;
	};
	/** Pictures of the file that were written again. */
	private pictures = new Set< XmlElement >();
	/** Changes decided with others, though the post did not show them. */
	private followed: Array< {
		kind: ChangeKind;
		author: string;
		decision: Decision;
	} > = [];
	/** Moves nobody decided, by author and date. */
	private moves = new Map< string, number >();
	private anchors = new Map< Leaf, Array< { at: number; xml: string } > >();
	private tableAnchors: Array< {
		leaf: Leaf;
		start?: string;
		end?: string;
	} > = [];

	/** Changes and settings of text that a notice says are gone. */
	private told = new Set< string >();
	private goneFormats = new Set< string >();
	private openedChunks = new Set< string | undefined >();

	/** How the file differs from the post, once it is written. */
	difference?: Difference;
	/** Places in the post whose suggestions are written anew. */
	private rewritten: number[];
	private isRetry: boolean;
	private files: Files;
	/** What each suggestion of the file is, by its identity. */
	private changeKinds = new Map< string, Set< ChangeKind > >();
	private marks = new Set< XmlElement >();
	private rewrittenText = new Set< string >();
	private places?: Map< Leaf, number >;
	private formerText?: Originals;
	private shownByKey?: Map< string | undefined, Leaf[] >;
	/** Formatting of text that is written anew. */
	private formats = new Set< string >();
	private reach: number;
	private ties: Ties;
	/** Whether one of several such paragraphs was edited in its place. */
	isPatched = false;
	/** Whether marks of the file stay that others would be written for. */
	isSpared = false;
	private formerRows: FormerRow[] = [];
	/** New paragraphs that got the mark of another one. */
	private takenOver = new Set< string >();
	/** Changes nobody decided that an edit took away. */
	private dropped = new Set< string >();
	/** Suggestions that went, though others of the same change did not. */
	private faded: NoteSpec[] = [];
	/** Changes on marks that would mean something else before a new block. */
	private lostMarks = new Set< XmlElement >();
	private spares?: Spares;

	constructor(
		input: WordPressExportInput,
		files: Files,
		ties: Ties,
		rewritten: number[] = [],
		reach = 0,
		spares?: Spares
	) {
		this.spares = spares;
		this.files = files;
		this.rewritten = [ ...rewritten ];
		this.isRetry = rewritten.length > 0;
		this.reach = reach;
		this.ties = ties;
		this.state = this.open( input.source ?? newSource( input.title ) );
		this.opened = this.state;
		this.importedContent = input.source ? this.state.imported.content : '';
		const { content, footnotes } = this.state.imported;
		this.links = new LinkRules(
			input.source
				? [ content, ...footnotes.map( ( note ) => note.content ) ]
				: [],
			input.postUrl
		);
		this.input = this.withPictures( {
			...input,
			content: this.links.apply( input.content ),
			footnotes: input.footnotes.map( ( note ) => ( {
				...note,
				content: this.links.apply( note.content ),
			} ) ),
		} );
		this.notes = new Map(
			input.notes.map( ( note ) => [ note.id, note ] )
		);
		const { leaves, unknown } = flatten( this.input.content );
		this.after = leaves;
		for ( const [ name, { text, inner, none } ] of unknown ) {
			const label = name.replace( /^core\//, '' ).replace( /-/g, ' ' );
			const start = `The ${ label } block has no equivalent in Word.`;
			for ( const [ code, message, count ] of [
				[ '', 'Only its text is exported.', text ],
				[ ':container', 'Only the blocks in it are exported.', inner ],
				[ ':left-out', 'It is not in the Word file.', none ],
			] as const ) {
				if ( count ) {
					this.lose(
						`block:${ name }${ code }`,
						`${ start } ${ message }`,
						count
					);
				}
			}
		}
		const { parts, documentPart } = this.state.index;
		this.original = parts[ documentPart ].source;
		if ( ! input.source ) {
			// Keys and hashes of a post whose file is not at hand say nothing.
			this.after.forEach( ( leaf ) => delete leaf.key );
			this.state.leaves = [];
		}
		this.markMerged();
		this.shown = this.state.leaves;
		this.shownKeys = this.after.map( ( { key } ) => key );
	}

	/**
	 * A block that somebody proposed to add or remove as a whole loses that when
	 * it is merged into another one. Its text stays proposed.
	 */
	private markMerged() {
		const { imported, leaves } = this.state;
		const pairs = pairNotes( imported.notes, this.input.notes );
		const live = new Set(
			this.after.flatMap( ( leaf ) => [ ...notesIn( leaf ) ] )
		);
		const keys = new Set( this.after.map( ( { key } ) => key ) );
		const isTied = tiedTo( this.input.notes );
		const textOf = textOfLeaf;
		const former = new Map(
			leaves.map( ( leaf ) => [ leaf.key, textOf( leaf ) ] )
		);
		for ( const leaf of leaves ) {
			const text = textOf( leaf );
			if (
				leaf.kind !== 'text' ||
				! text.trim() ||
				keys.has( leaf.key )
			) {
				continue;
			}
			for ( const { type, commentId } of leaf.markers ) {
				const note = pairs.get( Number( commentId ) );
				if (
					! /^pending-(?:insert|remove)$/.test( type ) ||
					! note ||
					note.decision ||
					isTied( note ) ||
					live.has( note.id )
				) {
					continue;
				}
				const home = this.after.find( ( item ) => {
					const now = textOf( item );
					const before = former.get( item.key );
					return (
						item.kind === 'text' &&
						before !== undefined &&
						! before.includes( text ) &&
						now !== text &&
						( now.endsWith( text ) || now.startsWith( text ) )
					);
				} );
				if ( ! home ) {
					continue;
				}
				// Offsets are those of tokens, which can be longer than one.
				const isLast = textOf( home ).endsWith( text );
				const { length } = leaf.tokens;
				const from = isLast ? home.tokens.length - length : 0;
				const mark = suggestionMark(
					type === 'pending-insert' ? 'add' : 'del',
					note.id
				);
				home.tokens = home.tokens.map( ( token, i ) =>
					i >= from && i < from + length
						? { ...token, marks: [ ...token.marks, mark ] }
						: token
				);
			}
		}
	}

	/**
	 * The post with the pictures of the file recognised.
	 * @param input
	 */
	private withPictures( input: WordPressExportInput ): WordPressExportInput {
		const { imported, leaves, doc } = this.state;
		const picturesOf = ( tokens: Token[] ) =>
			tokens.flatMap( ( { object } ) =>
				object?.tag === 'img' ? object : []
			);
		const inBody = picturesOf( leaves.flatMap( ( { tokens } ) => tokens ) );
		const inNotes = new Map(
			imported.footnotes.map( ( { id, content } ) => [
				id,
				picturesOf( tokensOf( content ) ),
			] )
		);
		const all = [ ...inBody, ...[ ...inNotes.values() ].flat() ];
		if ( ! all.length ) {
			return input;
		}
		const recognise = ( html: string, pictures: InlineObject[] ) =>
			withOwnPictures( html, pictures, doc.media, input.media ?? {} );
		return {
			...input,
			content: recognise( input.content, inBody ),
			footnotes: input.footnotes.map( ( note ) => ( {
				...note,
				content: recognise(
					note.content,
					inNotes.get( note.id ) ?? all
				),
			} ) ),
		};
	}

	private lose( code: string, message: string, count = 1 ) {
		const loss = this.losses.get( code );
		if ( loss ) {
			loss.count += count;
		} else {
			this.losses.set( code, { severity: 'lost', code, message, count } );
		}
	}

	private loseFields( count: number ) {
		this.lose(
			'field-text',
			'A decision or an edit took away part of a field, such as a link or a cross-reference. What it showed is ordinary text in the Word file.',
			count
		);
	}

	private open( bytes: Uint8Array ): State {
		const { doc, index, imported } = this.files.read( bytes );
		const unseen = this.unseenFormats( doc, imported );
		return {
			bytes,
			doc,
			index,
			imported,
			leaves: withoutFormats(
				flatten( imported.content ).leaves.filter(
					( { key } ) => key !== undefined
				),
				unseen
			),
		};
	}

	/**
	 * Whether the post showed a change, or it was made in the post. A decision
	 * can bring a change to light that was hidden before.
	 * @param root0
	 * @param root0.wordIds
	 * @param root0.author
	 * @param root0.date
	 */
	private wasSeen( { wordIds, author, date }: Change ): boolean {
		const known = this.changeKeys( wordIds, author, date ).flatMap(
			( key ) => this.originals.get( key ) ?? []
		);
		return (
			! known.length ||
			known.some( ( item ) => this.noteOfChange.has( item ) )
		);
	}

	/**
	 * Notes of an import for formatting the post never showed. The post does not
	 * have them, which is no edit: they stay as they are in the file.
	 * @param doc
	 * @param imported
	 */
	private unseenFormats(
		doc: DocxDocument,
		imported: WordPressImport
	): Set< number > {
		return new Set(
			imported.notes
				.filter( ( { word } ) => {
					const changes = ( word.changeIds ?? [] ).flatMap(
						( id ) => doc.changes[ id ] ?? []
					);
					return (
						changes.length > 0 &&
						changes.every(
							( change ) =>
								change.kind === 'format' &&
								! this.wasSeen( change )
						)
					);
				} )
				.map( ( { id } ) => id )
		);
	}

	run(): WordPressExport {
		this.linkNotes();
		this.applyDecisions();
		this.moves = movesOf( this.state.doc );
		this.undecided = {
			index: this.state.index,
			leaves: this.state.leaves,
			doc: this.state.doc,
			marks: markFormatsOf( this.state.index ),
			root: this.state.index.parts[ this.state.index.documentPart ].root,
			relations: targetsOf( this.state.index ),
		};
		this.plan();
		// Suggestions inside a table or a split or merge that was edited since
		// are taken out, and written again from what the post shows.
		for ( let round = 0; round < 4; round++ ) {
			const conflicts = this.conflicts();
			if ( ! conflicts.size ) {
				break;
			}
			if ( ! round ) {
				this.rememberRows( conflicts );
			}
			this.resolve( conflicts );
			this.plan();
		}
		const { state } = this;
		const { index, doc, imported } = state;
		const part = index.documentPart;
		const { source } = index.parts[ part ];
		this.writer = new PackageWriter( index );
		const written = this.items.flatMap(
			( { segment, leaves, state: how } ) => {
				const chunk = this.segments[ segment ?? -1 ]?.chunk;
				return chunk &&
					( how === 'edited' ||
						! sameLeaves(
							leaves,
							this.segments[ segment! ].leaves
						) )
					? [ chunk ]
					: [];
			}
		);
		this.comments = new CommentWriter(
			this.writer,
			doc,
			index,
			imported.notes,
			this.input.notes,
			( id ) =>
				written.some( ( chunk ) => id.startsWith( `${ chunk }/` ) )
		);
		this.footnotes = new FootnoteWriter(
			this.writer,
			this.input.footnotes,
			( name ) => this.context( name )
		);
		this.placeComments();
		let document = placeFragments(
			applySplices( source, this.writeBody() )
		);
		this.editFootnotes();
		document = repairRanges( document, source, ( id ) =>
			this.comments.deleted.has( id )
		);
		document = repairFields(
			document,
			source,
			( text ) =>
				this.after.some( ( { tokens } ) =>
					tokens
						.map( ( token ) => token.text )
						.join( '' )
						.includes( text )
				),
			( count ) => this.loseFields( count )
		);
		document = freeEditedFields(
			document,
			source,
			( count ) => this.loseFields( count ),
			( count ) =>
				this.lose(
					'field-result',
					'You changed text in a list that Word makes itself, such as a table of contents. The Word file has your text until somebody updates the list in Word.',
					count
				)
		);

		document = this.comments.finish( document, source );
		document = this.footnotes.finish( document, this.original );
		this.reportFormats( document );
		this.reportBookmarks( document, source );
		this.comments.writeParts();
		if ( document !== source ) {
			this.writer.setText( part, document );
		}
		if ( this.tableAnchors.length ) {
			this.commentTables( part );
		}
		const isUntouched = ! this.writer.isChanged();
		const bytes = this.numberLists(
			isUntouched ? state.bytes : writePackage( this.writer.commit() )
		);
		this.verify( bytes );
		return { bytes, losses: [ ...this.losses.values() ] };
	}

	// Decisions.

	private changeKeys( wordIds: string[], author: string, date?: string ) {
		return wordIds.map( ( id ) => `${ id } ${ author } ${ date ?? '' }` );
	}

	/** Remembers which note stands for which change of the original file. */
	private linkNotes() {
		const { doc, imported } = this.state;
		const pairs = pairNotes( imported.notes, this.input.notes );
		for ( const note of imported.notes ) {
			if ( note.kind === 'suggestion' ) {
				const own = pairs.get( note.id );
				const id = own ? String( own.id ) : `b${ note.id }`;
				this.importedNotes.set( id, own ?? note );
				this.changeKinds.set(
					id,
					new Set(
						( note.word.changeIds ?? [] ).flatMap(
							( change ) => doc.changes[ change ]?.kind ?? []
						)
					)
				);
				for ( const change of note.word.changeIds ?? [] ) {
					if ( ! this.noteOfChange.has( change ) ) {
						this.noteOfChange.set( change, id );
					}
				}
				const [ first = '' ] = note.word.changeIds ?? [];
				this.firstNotes.set( id, this.noteOfChange.get( first ) ?? id );
			}
		}
		for ( const { id, wordIds, author, date } of Object.values(
			doc.changes
		) ) {
			for ( const key of this.changeKeys( wordIds, author, date ) ) {
				addTo( this.originals, key, id );
			}
		}
	}

	/**
	 * Identity of a suggestion of the post.
	 * @param note
	 */
	private identityOf = ( note: number ) =>
		this.firstNotes.get( String( note ) ) ?? String( note );

	/** Identity of a suggestion of the current import: its note in the post. */
	private identities(): Map< number, string > {
		const { doc, imported } = this.state;
		const map = new Map< number, string >();
		for ( const note of imported.notes ) {
			if ( note.kind !== 'suggestion' ) {
				continue;
			}
			const change = doc.changes[ note.word.changeIds?.[ 0 ] ?? '' ];
			const [ key ] = change
				? this.changeKeys( change.wordIds, change.author, change.date )
				: [];
			const known = ( this.originals.get( key ) ?? [] ).map( ( id ) =>
				this.noteOfChange.get( id )
			);
			const id = known.find( ( item ) => item ) ?? `s${ note.id }`;
			map.set( note.id, id );
			if ( ! this.importedNotes.has( id ) ) {
				this.importedNotes.set( id, note );
			}
		}
		return map;
	}

	/**
	 * A table of the current import, its suggestions with the ids of the post.
	 * @param leaf
	 */
	private sectionsOf( leaf: Leaf ) {
		const identities = this.identities();
		const { head, body, foot } = sourcedAttributes( leaf.block );
		const mapped = ( rows: typeof body ) =>
			rows?.map( ( row ) => ( {
				...row,
				cells: row.cells.map( ( cell ) => ( {
					...cell,
					content: cell.content.replace(
						/(\bdata-suggestion-id=")(\d+)"/g,
						( _all, start, id ) => {
							const own = identities.get( Number( id ) );
							// One the post does not have is like no other.
							return `${ start }${
								own && ! own.startsWith( 's' )
									? own
									: Number( id ) + 1e9
							}"`;
						}
					),
				} ) ),
			} ) );
		return {
			head: mapped( head ),
			body: mapped( body ),
			foot: mapped( foot ),
		};
	}

	private applyDecisions() {
		const { index, imported, leaves } = this.state;
		const { decisions, gone, open, faded } = readDecisions(
			imported.notes,
			leaves,
			this.input.notes,
			this.after
		);
		this.faded = faded;
		if ( ! decisions.size ) {
			return;
		}
		for ( const id of decisions.keys() ) {
			if ( ! gone.has( id ) && ! open.has( id ) ) {
				this.decided.add( id );
			}
		}
		this.followInTables( decisions );
		const elements = new Map< XmlElement, Decision >();
		for ( const [ id, decision ] of decisions ) {
			for ( const element of index.changeNodes.get( id ) ?? [] ) {
				elements.set( element, decision );
			}
		}
		const { doc } = this.state;
		// A change with nothing in it goes with the last one of its author.
		const busy = new Set(
			Object.values( doc.changes ).flatMap( ( { id, author } ) =>
				decisions.has( id ) ? [] : author
			)
		);
		const { root } = index.parts[ index.documentPart ];
		for ( const tag of [ 'w:ins', 'w:del', 'w:moveFrom', 'w:moveTo' ] ) {
			for ( const element of descendants( root, tag ) ) {
				if (
					element.parent?.tag === 'w:p' &&
					! childElements( element ).length &&
					! busy.has( attr( element, 'w:author' ) ?? '' )
				) {
					elements.set( element, 'accepted' );
				}
			}
		}
		this.decidedNodes = new Map( elements );
		for ( const id of open ) {
			if ( ! gone.has( id ) ) {
				this.dropped.add( id );
			}
		}
		const removed = this.resolve(
			elements,
			this.movedRows( decisions ),
			true
		);
		this.reportGone(
			index.changeNodes,
			doc.changes,
			new Set( gone.keys() ),
			removed
		);
	}

	/**
	 * Rows all of whose content was moved, when each of these moves is done.
	 * @param decisions
	 */
	private movedRows( decisions: Map< string, Decision > ): Set< XmlElement > {
		const { doc, index } = this.state;
		const result = new Set< XmlElement >();
		const isGone = ( id: string ) =>
			decisions.get( id ) ===
			( doc.changes[ id ]?.kind === 'move-from'
				? 'accepted'
				: 'rejected' );
		const visit = ( blocks: DocBlock[] ) => {
			for ( const block of blocks ) {
				if ( block.type !== 'table' ) {
					continue;
				}
				for ( const { key, movedBy, cells } of block.rows ) {
					const row = index.nodes.get( key );
					if ( row && movedBy?.length && movedBy.every( isGone ) ) {
						result.add( row );
					} else {
						cells.forEach( ( cell ) => visit( cell.blocks ) );
					}
				}
			}
		};
		visit( doc.blocks );
		return result;
	}

	/**
	 * A proposed row or cell WordPress does not mark follows its own content,
	 * decided one way: for the reader that is one change. One without content,
	 * like the cells under a merged one, follows what else the author changed in
	 * the table at the same time, and that is reported. Formatting never follows:
	 * what the post did not show stays undecided.
	 * @param decisions
	 */
	private followInTables( decisions: Map< string, Decision > ) {
		const { doc, index, imported } = this.state;
		const shown = new Set(
			imported.notes.flatMap( ( { word } ) => word.changeIds ?? [] )
		);
		/** Decisions by author and date, in each cell, row and table. */
		const decided = new Map<
			XmlElement,
			Map< string, Set< Decision | undefined > >
		>();
		const hidden: Array< { change: Change; element: XmlElement } > = [];
		const keyOfChange = ( { author, date }: Change ) =>
			`${ author }\n${ date ?? '' }`;
		for ( const change of Object.values( doc.changes ) ) {
			const isShown = shown.has( change.id );
			for ( const element of index.changeNodes.get( change.id ) ?? [] ) {
				if ( ! isShown ) {
					if ( /^(cell|row)-/.test( change.kind ) ) {
						hidden.push( { change, element } );
					}
					continue;
				}
				for ( let at = element.parent; at; at = at.parent ) {
					if ( ! /^w:(tc|tr|tbl)$/.test( at.tag ) ) {
						continue;
					}
					const own = decided.get( at ) ?? new Map();
					decided.set( at, own );
					const key = keyOfChange( change );
					own.set(
						key,
						( own.get( key ) ?? new Set() ).add(
							decisions.get( change.id )
						)
					);
				}
			}
		}
		const results = new Map<
			Change,
			Array< { decision?: Decision; isOwn: boolean } >
		>();
		for ( const { change, element } of hidden ) {
			const find = ( tag: string ) => {
				let at: XmlElement | undefined = element;
				while ( at && at.tag !== tag ) {
					at = at.parent;
				}
				return at && decided.get( at )?.get( keyOfChange( change ) );
			};
			const own = find(
				change.kind.startsWith( 'row' ) ? 'w:tr' : 'w:tc'
			);
			const [ decision, ...others ] = own ?? find( 'w:tbl' ) ?? [];
			addTo( results, change, {
				decision: others.length ? undefined : decision,
				isOwn: !! own,
			} );
		}
		for ( const [ { id, kind, author }, list ] of results ) {
			const [ { decision } ] = list;
			if (
				! decision ||
				! list.every( ( item ) => item.decision === decision )
			) {
				continue;
			}
			decisions.set( id, decision );
			if ( ! list.every( ( { isOwn } ) => isOwn ) ) {
				this.followed.push( { kind, author, decision } );
			}
		}
	}

	/**
	 * Decides changes in the XML and reads the result.
	 * @param decisions
	 * @param goneRows
	 * @param isDecision
	 */
	private resolve(
		decisions: Map< XmlElement, Decision >,
		goneRows: Set< XmlElement > = new Set(),
		isDecision = false
	): Set< XmlElement > {
		const gone = new Set< XmlElement >();
		const { index } = this.state;
		const byRoot = new Map< XmlElement, Map< XmlElement, Decision > >();
		for ( const [ element, decision ] of decisions ) {
			let root = element;
			while ( root.parent ) {
				root = root.parent;
			}
			byRoot.set(
				root,
				( byRoot.get( root ) ?? new Map() ).set( element, decision )
			);
		}
		const made = new Map<
			string,
			{ kept: XmlElement[][]; root: XmlElement }
		>();
		for ( const [ part, { source, encoding, root } ] of Object.entries(
			index.parts
		) ) {
			const own = byRoot.get( root );
			if ( ! own ) {
				continue;
			}
			const { xml, kept, fieldsLost, movesSplit, removed } =
				resolveChanges( root, own, goneRows );
			removed.forEach( ( element ) => gone.add( element ) );
			if ( fieldsLost ) {
				this.loseFields( fieldsLost );
			}
			if ( movesSplit && isDecision ) {
				this.lose(
					'move-split',
					'Only one side of moved text was decided. The other side is an ordinary insertion or deletion in the Word file, by the same author.',
					movesSplit
				);
			}
			made.set( part, { kept, root } );
			index.package.set(
				part,
				encodeXml(
					withoutShells(
						dropBrokenFields(
							source.slice( 0, root.start ) +
								xml +
								source.slice( root.end ),
							root,
							( count ) => this.loseFields( count )
						),
						source
					),
					encoding
				)
			);
		}
		if ( ! made.size ) {
			return gone;
		}
		const next = this.open( writePackage( index.package ) );
		const document = made.get( index.documentPart );
		if ( document ) {
			const places = [
				...descendants( next.index.parts[ index.documentPart ].root ),
			].filter( ( { tag } ) => /^w:(p|tbl|tr)$/.test( tag ) );
			const target = new Map< XmlElement, XmlElement >();
			document.kept.forEach( ( sources, i ) =>
				sources.forEach( ( element ) =>
					target.set( element, places[ i ] )
				)
			);
			const keys = new Map(
				[ ...next.index.nodes ].map( ( [ key, node ] ) => [
					node,
					key,
				] )
			);
			for ( const leaf of this.after ) {
				const element = index.nodes.get( leaf.key ?? '' );
				const key = element && keys.get( target.get( element )! );
				if ( key ) {
					leaf.key = key;
				} else {
					delete leaf.key;
				}
			}
		}
		this.state = next;
		return gone;
	}

	// Planning: which blocks belong to which paragraphs, and which changed.

	private plan() {
		this.takenOver.clear();
		this.lostMarks.clear();
		const { doc, index, leaves } = this.state;
		const byKey = new Map< string, Leaf[] >();
		for ( const leaf of leaves ) {
			addTo( byKey, leaf.key!, leaf );
		}
		this.segments = [];
		this.paragraphs.clear();
		let chain: Paragraph[] = [];
		const flush = () => {
			const paragraphs = chain;
			chain = [];
			const own = [
				...new Set(
					paragraphs.flatMap( ( { key } ) => byKey.get( key ) ?? [] )
				),
			].sort( ( a, b ) => leaves.indexOf( a ) - leaves.indexOf( b ) );
			// A split or a merge ties paragraphs together, and one without a
			// block has its text in the next one. All others stand alone.
			const group = paragraphs.length > 1 ? paragraphs : undefined;
			const isKnown = ( { key }: Paragraph ) => index.nodes.has( key );
			const groupsOf = ( key: string ) =>
				( byKey.get( key ) ?? [] ).flatMap( ( { markers } ) =>
					markers.flatMap( ( { groupId } ) => groupId ?? [] )
				);
			let from = 0;
			while ( from < paragraphs.length ) {
				let to = from;
				if ( this.ties === 'marks' && group ) {
					to = paragraphs.length - 1;
				}
				for ( let i = from; i <= to; i++ ) {
					const { key } = paragraphs[ i ];
					if ( ! byKey.has( key ) && i + 1 < paragraphs.length ) {
						to = Math.max( to, i + 1 );
					}
					for ( const id of this.ties === 'none'
						? []
						: groupsOf( key ) ) {
						to = Math.max(
							to,
							paragraphs.findLastIndex( ( other ) =>
								groupsOf( other.key ).includes( id )
							)
						);
					}
				}
				const tied = paragraphs.slice( from, to + 1 );
				const shown = own.filter( ( leaf ) =>
					tied.some( ( { key } ) => leaf.key === key )
				);
				const elements = tied.flatMap(
					( { key } ) => this.sourcesOf( key ).elements
				);
				if (
					this.ties === 'none' &&
					tied.length > 1 &&
					shown.length === tied.length &&
					elements.length === tied.length
				) {
					// Blocks can share a key, but not a paragraph.
					shown.forEach( ( leaf, i ) =>
						this.segments.push( {
							kind: 'text',
							elements: [ elements[ i ] ],
							leaves: [ leaf ],
							isSimple: true,
							group,
						} )
					);
				} else if ( shown.length ) {
					const isSimple =
						shown.length === 1 &&
						tied.every( isKnown ) &&
						( this.ties === 'none' ||
							! groupsOf( shown[ 0 ].key! ).length ) &&
						( this.ties !== 'marks' || tied.length === 1 );
					this.segments.push( {
						kind: 'text',
						elements,
						...( isSimple &&
							elements.length > 1 && {
								joined: joinSource( elements ),
							} ),
						leaves: shown,
						isSimple,
						group,
					} );
				}
				from = to + 1;
			}
		};
		for ( const block of doc.blocks ) {
			const [ , chunk ] = /^(.+?)\/import\//.exec( block.key ) ?? [];
			if ( chunk ) {
				// A file embedded in this one stays closed until it is edited.
				flush();
				const own = byKey.get( block.key ) ?? [];
				const last = this.segments[ this.segments.length - 1 ];
				if ( last?.chunk === chunk ) {
					last.leaves.push(
						...own.filter(
							( leaf ) => ! last.leaves.includes( leaf )
						)
					);
				} else if ( own.length ) {
					this.segments.push( {
						kind: 'text',
						elements: [ index.nodes.get( chunk )! ],
						leaves: own,
						isSimple: false,
						chunk,
					} );
				}
				continue;
			}
			if ( block.type === 'paragraph' ) {
				this.paragraphs.set( block.key, block );
				chain.push( block );
				if ( ! block.markChanges.length ) {
					flush();
				}
				continue;
			}
			flush();
			const own = byKey.get( block.key );
			if ( block.type === 'opaque' && own ) {
				const node = index.nodes.get( block.key );
				this.segments.push( {
					kind: 'text',
					elements: node ? [ node ] : [],
					leaves: own,
					isSimple: false,
					isOpaque: true,
				} );
			}
			if ( block.type === 'table' && own ) {
				this.segments.push( {
					kind: 'table',
					elements: tableElements( block, index.nodes ),
					leaves: own,
					isSimple: own.length === 1,
					table: block,
				} );
			}
		}
		flush();
		this.mergeSegments();

		const segmentsOf = new Map< string, number[] >();
		this.segments.forEach( ( { leaves: own }, i ) =>
			new Set( own.map( ( { key } ) => key! ) ).forEach( ( key ) =>
				addTo( segmentsOf, key, i )
			)
		);
		const owners = this.after.map( ( leaf ) => {
			const known = segmentsOf.get( leaf.key ?? '' ) ?? [];
			let segment: number | undefined = known[ 0 ];
			if ( known.length > 1 ) {
				const same = known.findIndex( ( i ) =>
					sameLeaves( this.segments[ i ].leaves, [ leaf ] )
				);
				[ segment ] = known.splice( Math.max( same, 0 ), 1 );
			}
			return segment !== undefined &&
				( !! this.segments[ segment ].chunk ||
					!! this.segments[ segment ].isOpaque ||
					( this.segments[ segment ].kind === 'table' ) ===
						( leaf.kind === 'table' ) )
				? segment
				: undefined;
		} );
		this.matchByContent( owners );
		this.items = [];
		const used = new Set< number >();
		this.after.forEach( ( leaf, i ) => {
			const segment = owners[ i ];
			const last = this.items[ this.items.length - 1 ];
			if ( segment !== undefined && last?.segment === segment ) {
				last.leaves.push( leaf );
			} else if ( segment === undefined || used.has( segment ) ) {
				this.items.push( { leaves: [ leaf ], state: 'new' } );
			} else {
				used.add( segment );
				this.items.push( { leaves: [ leaf ], segment, state: 'same' } );
			}
		} );

		const isTrackedMove = ( { leaves: [ leaf ] }: Item ) =>
			leaf.markers.some( ( { type } ) => type === 'pending-move' );
		const linked = this.items.filter(
			( item ) => item.segment !== undefined && ! isTrackedMove( item )
		);
		const inOrder = new Set(
			longestIncreasing( linked.map( ( { segment } ) => segment! ) ).map(
				( i ) => linked[ i ]
			)
		);
		for ( const item of this.items ) {
			if ( item.segment === undefined ) {
				continue;
			}
			const { leaves: own, table } = this.segments[ item.segment ];
			if ( ! inOrder.has( item ) ) {
				item.state = 'moved';
			} else if (
				! sameLeaves( own, item.leaves ) &&
				! (
					table &&
					own.length === 1 &&
					item.leaves.length === 1 &&
					sameMarkers( own[ 0 ], item.leaves[ 0 ] ) &&
					sameButBlanks(
						table,
						index.nodes,
						sourcedAttributes( own[ 0 ].block ),
						sourcedAttributes( item.leaves[ 0 ].block )
					)
				)
			) {
				item.state = 'edited';
			}
		}
		this.settleMarks();
	}

	/**
	 * The mark of a paragraph can have the change of the next one. Blocks that
	 * come, go or move between them need marks of their own again.
	 */
	private settleMarks() {
		const groups = new Map< Paragraph[], number[] >();
		this.segments.forEach( ( { group }, i ) => {
			if ( group ) {
				addTo( groups, group, i );
			}
		} );
		for ( const own of groups.values() ) {
			const places = this.items.flatMap( ( { segment }, i ) =>
				own.includes( segment ?? -1 ) ? i : []
			);
			const items = this.items.slice(
				places[ 0 ],
				( places.at( -1 ) ?? -1 ) + 1
			);
			const isWhole =
				items.length === own.length &&
				items.every(
					( { segment, state, leaves }, i ) =>
						segment === own[ i ] &&
						state !== 'moved' &&
						leaves.length === this.segments[ segment ].leaves.length
				);
			if ( ! isWhole ) {
				this.isPatched = true;
				const open = this.openAfter( own );
				let run: Item[] = [];
				for ( const item of [ ...items, undefined ] ) {
					if (
						run.length &&
						( ! item ||
							item.state === 'moved' ||
							run.at( -1 )!.state === 'moved' ||
							item.segment !== run.at( -1 )!.segment! + 1 )
					) {
						this.remark( run, open, own.at( -1 ) );
						run = [];
					}
					if ( item && own.includes( item.segment ?? -1 ) ) {
						run.push( item );
					}
				}
			} else if ( items.some( ( { state } ) => state === 'edited' ) ) {
				this.isPatched = true;
			}
		}
		// A mark can also have a change that means nothing where it is, such as
		// the deletion of the last one before a table. It would, before a block.
		this.items.forEach( ( item, i ) => {
			const next = this.items[ i + 1 ];
			const segment = this.segments[ item.segment ?? -1 ];
			if (
				item.isRemarked ||
				! next ||
				next.leaves[ 0 ].kind === 'table' ||
				! segment?.isSimple ||
				segment.table ||
				segment.group ||
				( next.segment === item.segment! + 1 &&
					next.state !== 'moved' ) ||
				! markChangesOf( segment.elements[ 0 ] ).length
			) {
				return;
			}
			this.isPatched = true;
			const changes = markChangesOf( segment.elements[ 0 ] );
			// It still means nothing on the last new block before the table.
			let last = i + 1;
			while (
				this.items[ last ]?.state === 'new' &&
				this.items[ last ].leaves.every(
					( { kind } ) => kind === 'text'
				)
			) {
				last++;
			}
			const heir = this.items[ last - 1 ];
			this.remark( [ item ], this.openAfter( [ item.segment! ] ) );
			if (
				last > i + 1 &&
				this.items[ last ]?.leaves[ 0 ].kind === 'table' &&
				heir.leaves.length === 1 &&
				! heir.carries &&
				! this.countsOf( heir.leaves[ 0 ] ).some( Boolean )
			) {
				heir.idle = changes;
			} else {
				changes.forEach( ( change ) => this.lostMarks.add( change ) );
			}
		} );
	}

	/**
	 * Suggestions of one kind or the other on a block: inserted, deleted.
	 * @param leaf
	 */
	private countsOf( leaf: Leaf ): number[] {
		const { inserts, deletes } = this.statusOf( leaf, String ).whole;
		return [ inserts, deletes ].map( ( { length } ) =>
			Math.min( length, 1 )
		);
	}

	/**
	 * How many changes on the marks of paragraphs up to one are about blocks
	 * after it, by kind.
	 * @param segments Places of paragraphs that follow each other.
	 */
	private openAfter( segments: number[] ): Map< number, number[] > {
		const result = new Map< number, number[] >();
		let open = [ 0, 0 ];
		for ( const place of segments ) {
			const { elements, leaves } = this.segments[ place ];
			const changes = markChangesOf( elements.at( -1 ) );
			const counts = leaves.map( ( leaf ) => this.countsOf( leaf ) );
			open = [ /ins|moveTo/, /del|moveFrom/ ].map(
				( kind, k ) =>
					open[ k ] +
					Number( changes.some( ( { tag } ) => kind.test( tag ) ) ) -
					counts.reduce( ( sum, count ) => sum + count[ k ], 0 )
			);
			result.set( place, open );
		}
		return result;
	}

	/**
	 * Has paragraphs that follow each other get marks of their own, unless
	 * those of the file still say the same.
	 * @param items
	 * @param open  Changes about what comes after each paragraph of the file.
	 * @param end   The last paragraph that these are about.
	 */
	private remark(
		items: Item[],
		open: Map< number, number[] >,
		end?: number
	) {
		const segments = items.map(
			( { segment } ) => this.segments[ segment! ]
		);
		const isKnown =
			!! this.spares &&
			items.every(
				( { leaves }, i ) =>
					segments[ i ].isSimple &&
					leaves.length === 1 &&
					leaves[ 0 ].kind === 'text' &&
					String( this.countsOf( leaves[ 0 ] ) ) ===
						String( this.countsOf( segments[ i ].leaves[ 0 ] ) )
			);
		const last = items.at( -1 )!.segment!;
		if (
			isKnown &&
			( last === end || ! open.get( last )!.some( Boolean ) )
		) {
			const [ first ] = items;
			const incoming = open.get( first.segment! - 1 ) ?? [ 0, 0 ];
			const previous = this.items[ this.items.indexOf( first ) - 1 ];
			const [ leaf ] = first.leaves;
			if ( ! incoming.some( Boolean ) ) {
				this.isSpared = true;
				return;
			}
			// A change on the mark of a paragraph is about what comes next: a
			// new block can have those of the one that it now stands before.
			if (
				first.state !== 'moved' &&
				String( incoming ) === String( this.countsOf( leaf ) ) &&
				previous?.state === 'new' &&
				previous.leaves.length === 1 &&
				previous.leaves[ 0 ].kind === 'text' &&
				! this.countsOf( previous.leaves[ 0 ] ).some( Boolean )
			) {
				this.isSpared = true;
				if ( this.spares === 'lent' ) {
					previous.carries = leaf;
					previous.lent = this.lentTo( first );
					this.takenOver.add(
						quoted( textOfLeaf( previous.leaves[ 0 ] ) )
					);
					return;
				}
			}
		}
		items.forEach( ( item, i ) => {
			if ( segments[ i ].isSimple ) {
				if ( item.state === 'same' ) {
					item.state = 'edited';
				}
				item.isRemarked = true;
				item.lent = this.lentTo( item );
			}
		} );
	}

	/**
	 * The changes on the mark before a paragraph, if nothing else keeps them.
	 * @param item
	 */
	private lentTo( item: Item ): XmlElement[] {
		const before = item.segment! - 1;
		const lender = this.items.find( ( { segment } ) => segment === before );
		return ! lender || lender.isRemarked
			? markChangesOf( this.segments[ before ]?.elements.at( -1 ) )
			: [];
	}

	/** Joins segments whose blocks alternate: a list replaced as a whole. */
	private mergeSegments() {
		const { leaves } = this.state;
		const merged: Array< { segment: Segment; end: number } > = [];
		const order = new Map( leaves.map( ( leaf, i ) => [ leaf, i ] ) );
		const placeOf = ( leaf: Leaf ) => order.get( leaf ) ?? -1;
		for ( const segment of this.segments ) {
			const places = segment.leaves.map( placeOf );
			const start = Math.min( ...places );
			let end = Math.max( ...places );
			let from = merged.length;
			while ( from && start < merged[ from - 1 ].end ) {
				from--;
			}
			if ( from === merged.length ) {
				merged.push( { segment, end } );
				continue;
			}
			const [ { segment: first, end: before }, ...others ] =
				merged.splice( from );
			end = Math.max( end, before );
			const all = new Set( first.leaves );
			for ( const other of [
				...others.map( ( item ) => item.segment ),
				segment,
			] ) {
				appendAll( first.elements, other.elements );
				other.leaves.forEach( ( leaf ) => all.add( leaf ) );
			}
			others.forEach( ( other ) => {
				end = Math.max( end, other.end );
			} );
			first.leaves = [ ...all ].sort(
				( x, y ) => placeOf( x ) - placeOf( y )
			);
			first.isSimple = false;
			delete first.joined;
			merged.push( { segment: first, end } );
		}
		this.segments = merged.map( ( { segment } ) => segment );
	}

	/**
	 * Keys go astray when a decision joins paragraphs, or a block is copied.
	 * Content that did not change says more than a key does, and a block
	 * without a key may be an edited version of a paragraph that has no block.
	 * @param owners
	 */
	private matchByContent( owners: Array< number | undefined > ) {
		const { after, segments } = this;
		const isSame = ( i: number ) => {
			const segment = segments[ owners[ i ] ?? -1 ];
			return !! segment?.leaves.some(
				( { signature } ) => signature === after[ i ].signature
			);
		};
		const settled = new Set< number >();
		const open: number[] = [];
		after.forEach( ( _leaf, i ) => {
			if ( isSame( i ) && ! settled.has( owners[ i ]! ) ) {
				settled.add( owners[ i ]! );
			} else if ( ! segments[ owners[ i ] ?? -1 ]?.leaves[ 1 ] ) {
				open.push( i );
			}
		} );
		const free = () =>
			segments.flatMap( ( segment, i ) =>
				segment.isSimple && ! settled.has( i ) ? [ i ] : []
			);
		let rest = free();
		for ( const [ x, y ] of diff(
			rest.map( ( i ) => segments[ i ].leaves[ 0 ].signature ),
			open.map( ( i ) => after[ i ].signature )
		) ) {
			if (
				after[ open[ y ] ].tokens.length ||
				segments[ rest[ x ] ].table
			) {
				owners[ open[ y ] ] = rest[ x ];
				settled.add( rest[ x ] );
				open[ y ] = -1;
			}
		}
		// A segment given away takes no other blocks with it.
		for ( const i of open ) {
			if ( i >= 0 && settled.has( owners[ i ] ?? -1 ) && ! isSame( i ) ) {
				const near = owners[ i - 1 ] ?? owners[ i + 1 ];
				if ( near !== owners[ i ] ) {
					owners[ i ] = undefined;
				} else if ( ! this.isPart( after[ i ], segments[ near! ] ) ) {
					owners[ i ] = undefined;
				}
			}
		}
		owners.forEach( ( segment ) => settled.add( segment ?? -1 ) );
		rest = free();
		for ( const i of open ) {
			const leaf = after[ i ];
			if (
				! leaf ||
				owners[ i ] !== undefined ||
				! leaf.tokens.length ||
				! rest.length
			) {
				continue;
			}
			let low = -1;
			for ( let j = i - 1; j >= 0 && low < 0; j-- ) {
				low = owners[ j ] ?? -1;
			}
			let high = segments.length;
			for (
				let j = i + 1;
				j < after.length && high === segments.length;
				j++
			) {
				high = owners[ j ] ?? high;
			}
			const best = rest
				.filter(
					( at ) => at > low && at < high && ! settled.has( at )
				)
				.slice( 0, 20 )
				.map( ( at ) => ( {
					at,
					score: likeness( segments[ at ].leaves[ 0 ], leaf ),
				} ) )
				.sort( ( a, b ) => b.score - a.score )[ 0 ];
			if ( best && best.score > 0.5 ) {
				owners[ i ] = best.at;
				settled.add( best.at );
			}
		}
	}

	/**
	 * Whether a block has text of a paragraph: the other half of a split.
	 * @param leaf
	 * @param root0
	 * @param root0.leaves
	 */
	private isPart( leaf: Leaf, { leaves }: Segment ): boolean {
		return likeness( leaves[ 0 ], leaf ) > 0;
	}

	/** Changes to take out before writing: decision by change element. */
	private conflicts(): Map< XmlElement, Decision > {
		const result = new Map< XmlElement, Decision >();
		const { doc, index, imported } = this.state;
		// What no suggestion stands for is left alone.
		const shown = new Set(
			imported.notes
				.flatMap( ( { word } ) => word.changeIds ?? [] )
				.filter( ( id ) => {
					const change = doc.changes[ id ];
					return (
						change &&
						( ! /format$/.test( change.kind ) ||
							this.wasSeen( change ) )
					);
				} )
		);
		const owner = new Map< XmlElement, Segment >();
		// Rows and cells nobody edited, in tables somebody did.
		const rows = new Set< XmlElement >();
		for ( const { segment, state, leaves } of this.items ) {
			if ( segment === undefined || state === 'same' ) {
				continue;
			}
			const own = this.segments[ segment ];
			if (
				( own.kind === 'text' && own.isSimple ) ||
				( state === 'moved' && sameLeaves( own.leaves, leaves ) )
			) {
				continue;
			}
			own.elements.forEach( ( element ) => owner.set( element, own ) );
			const isProposal = [ ...own.leaves, ...leaves ].some(
				( { markers } ) => markers.length
			);
			if (
				own.table &&
				this.ties === 'none' &&
				! isProposal &&
				own.leaves.length === 1 &&
				leaves.length === 1
			) {
				rowsKept(
					own.table,
					index.nodes,
					this.sectionsOf( own.leaves[ 0 ] ),
					sourcedAttributes( leaves[ 0 ].block )
				).forEach( ( row ) => rows.add( row ) );
				this.isPatched ||= rows.size > 0;
			}
			if ( own.kind === 'text' && ! own.chunk ) {
				this.rememberFormats( own.elements );
			}
		}
		for ( const place of this.rewritten.splice( 0 ) ) {
			const item = this.items.find( ( { leaves } ) =>
				leaves.includes( this.after[ place ] )
			);
			if ( item?.segment === undefined ) {
				continue;
			}
			for ( let i = -this.reach; i <= this.reach; i++ ) {
				const own = this.segments[ item.segment + i ];
				own?.elements.forEach( ( element ) =>
					owner.set( element, own )
				);
			}
		}
		if ( ! owner.size ) {
			return result;
		}
		for ( const [ id, elements ] of index.changeNodes ) {
			if ( ! shown.has( id ) ) {
				continue;
			}
			for ( const element of elements ) {
				let at: XmlElement | undefined = element;
				let cell: XmlElement | undefined;
				let isKept = false;
				while ( at && ! owner.has( at ) ) {
					isKept ||= rows.has( at );
					if ( at.tag === 'w:tc' ) {
						cell = at;
					}
					at = at.parent;
				}
				// The text in such a cell is not written anew.
				const isLeft =
					cell &&
					isClosed( cell ) &&
					element.parent !== child( cell, 'w:tcPr' );
				if ( at && ! isLeft && ! isKept ) {
					const { kind, leaves } = owner.get( at )!;
					const isNew =
						kind === 'table' &&
						leaves.length === 1 &&
						leaves[ 0 ].markers[ 0 ]?.type === 'pending-insert';
					result.set( element, isNew ? 'accepted' : 'rejected' );
				}
			}
		}
		return result;
	}

	// Writing.

	/**
	 * The paragraphs of the file behind a key, and one paragraph with the text of
	 * all of them.
	 * @param key
	 */
	private sourcesOf( key: string ) {
		const { nodes, joined } = this.state.index;
		const node = nodes.get( key );
		const elements = joined.get( key ) ?? ( node ? [ node ] : [] );
		return {
			elements: [ ...elements ],
			...( elements.length > 1 && { joined: joinSource( elements ) } ),
		};
	}

	private joinedParagraphs(): Map< XmlElement, XmlElement[] > {
		return new Map(
			[ ...this.state.index.joined.values() ].map( ( elements ) => [
				elements[ 0 ],
				elements,
			] )
		);
	}

	private zones = new Map< string, Map< string, string > >();

	/**
	 * The time of a change without its time zone, as the file gave it.
	 * @param note
	 * @param part
	 */
	private zoneOf( note: NoteSpec, part: string ): string {
		let zones = this.zones.get( part );
		if ( ! zones ) {
			zones = new Map();
			this.zones.set( part, zones );
			const { root, source } = this.state.index.parts[ part ];
			const [ , prefix ] = source.match( /\s(\w+):dateUtc=/ ) ?? [];
			const isKnown = root.attributes.some(
				( { name } ) => name === `xmlns:${ prefix }`
			);
			for ( const item of isKnown ? descendants( root ) : [] ) {
				const zone = item.attributes.find(
					( { name } ) => name === `${ prefix }:dateUtc`
				);
				if ( zone ) {
					zones.set(
						`${ attr( item, 'w:author' ) } ${ attr(
							item,
							'w:date'
						) }`,
						` ${ zone.name }="${ escapeAttribute( zone.value ) }"`
					);
				}
			}
		}
		const { author, date } = note.word ?? {};
		return zones.get( `${ author } ${ date }` ) ?? '';
	}

	private context( part: string ): RunContext {
		const { writer } = this;
		return {
			prefix: writer.prefix,
			revision: ( status ) => {
				const id = Number( status );
				const note = this.notes.get( id ) ??
					this.importedNotes.get( status ) ?? {
						id,
						kind: 'suggestion',
						author: 'WordPress',
						text: '',
						word: { wordIds: [], author: 'WordPress' },
					};
				return `${ writer.prefix }id="${ writer.freshId() }" ${ authorAttributes(
					note,
					writer.prefix
				) }${ this.zoneOf( note, part ) }`;
			},
			formatBefore: ( status, format ) =>
				this.formatBefore( Number( status ), format ),
			joined: this.joinedParagraphs(),
			isFromFile: ( id ) => this.changeKinds.has( id ),
			originals: () => this.originalText(),
			marks: this.marks,
			onField: () => this.loseFields( 1 ),
			onMark: ( local, suggestion, text ) =>
				this.noteRewritten( local, suggestion, text ),
			isRetry: this.isRetry,
			link: ( href ) => {
				const address = this.links.address( href );
				if ( ! address ) {
					this.links.refuse( href );
					return undefined;
				}
				return address.startsWith( '#' )
					? `${ writer.prefix }anchor="${ escapeAttribute(
							address.slice( 1 )
						) }"`
					: relationAttribute(
							writer.text( part ),
							writer.link( address, part )
						);
			},
			object: ( object ) => {
				const note = object.attrs.find(
					( [ name ] ) => name === 'data-fn'
				)?.[ 1 ];
				if ( note ) {
					return this.footnotes.anchor( note );
				}
				const content =
					object.tag === 'img'
						? ( this.likeInFile( part, object ) ??
							pictureXml( writer, part, object, {
								...this.state.doc.media,
								...this.input.media,
							} ) )
						: '';
				if ( ! content ) {
					this.lose(
						'image',
						'An image that is not in the post’s media is not exported.'
					);
				} else if ( /\sr:link="/.test( content ) ) {
					this.lose(
						'image-linked',
						'The file of an image was not at hand. The Word file links to its address, so the image is missing for people who cannot open that address.'
					);
				}
				return { content };
			},
			picture: ( xml, change ) => {
				const edited = editedPictureXml( xml, change );
				if ( edited === undefined ) {
					this.lose(
						'image-edit',
						'The new size or description of an image is not written to the file, because Word stores this image in an old format.'
					);
				}
				return edited;
			},
			freshId: () => writer.freshId(),
		};
	}

	/**
	 * A picture that is written again keeps how it is placed in the file, such
	 * as floating next to the text.
	 * @param part
	 * @param object
	 */
	private likeInFile( part: string, object: InlineObject ) {
		const { root, relations } = this.undecided;
		const { src, alt, width, height } = pictureOf( object );
		const [ , target ] = /^docx-media:(.+)$/.exec( src ) ?? [];
		if ( part !== this.state.index.documentPart || ! target ) {
			return undefined;
		}
		const found = [ ...descendants( root, 'w:drawing' ) ].filter(
			( drawing ) => {
				const inner = [ ...descendants( drawing ) ];
				const blips = inner.filter( ( { tag } ) => tag === 'a:blip' );
				return (
					drawing.parent?.tag === 'w:r' &&
					blips.length === 1 &&
					relations.get( attr( blips[ 0 ], 'r:embed' ) ?? '' ) ===
						target &&
					! inner.some( ( { tag } ) => tag === 'w:txbxContent' )
				);
			}
		);
		const same = found.filter(
			( item ) =>
				( attr(
					[ ...descendants( item, 'wp:docPr' ) ][ 0 ],
					'descr'
				) ?? '' ) === alt
		);
		// The ones that were not written yet come first.
		const pool = same.length ? same : found;
		const model =
			pool.find( ( item ) => ! this.pictures.has( item ) ) ?? pool[ 0 ];
		if ( ! model ) {
			return undefined;
		}
		this.pictures.add( model );
		const extent = [ ...descendants( model, 'wp:extent' ) ][ 0 ];
		const isSize = ( size: number | undefined, name: string ) =>
			! size ||
			Math.abs( Number( attr( extent, name ) ) / 9525 - size ) < 1;
		const isSame =
			same.length && isSize( width, 'cx' ) && isSize( height, 'cy' );
		const own = model.src
			.slice( model.start, model.end )
			.replace(
				/(<\w+:docPr\b[^>]*?\sid=")\d+"/,
				( _all, start ) => `${ start }${ this.writer.freshId() }"`
			);
		return isSame ? own : editedPictureXml( own, { alt, width, height } );
	}

	/**
	 * Formatting before a suggestion, from what its payload records.
	 * @param id
	 * @param format
	 */
	private formatBefore( id: number, format: TextFormat ): TextFormat {
		const operation = this.notes
			.get( id )
			?.payload?.operations.find(
				( { suggestionType } ) => suggestionType === 'format'
			);
		if ( typeof operation?.beforeHTML === 'string' ) {
			const runs = parseRichText( operation.beforeHTML );
			const formats = runs.map( ( { marks } ) => formatOf( marks ) );
			if ( formats.length === 1 ) {
				return formats[ 0 ];
			}
			// Several stretches: take the first that differs from the new one.
			const other = formats.find(
				( item ) => JSON.stringify( item ) !== JSON.stringify( format )
			);
			if ( other ) {
				return other;
			}
		}
		return {};
	}

	private pen( part: string ): ParagraphWriter {
		let pen = this.pens.get( part );
		if ( ! pen ) {
			pen = new ParagraphWriter(
				this.writer,
				this.context( part ),
				this.paragraphs,
				this.after,
				this.state.index.nodes,
				this.state.leaves
			);
			this.pens.set( part, pen );
		}
		return pen;
	}

	/**
	 * Which suggestions are on a character of a leaf.
	 * @param leaf
	 * @param identity
	 */
	private statusOf( leaf: Leaf, identity: ( id: number ) => string ) {
		const inserts: string[] = [];
		const deletes: string[] = [];
		for ( const { type, commentId } of leaf.markers ) {
			if ( type === 'pending-insert' ) {
				inserts.push( identity( Number( commentId ) ) );
			} else if ( type === 'pending-remove' ) {
				deletes.push( identity( Number( commentId ) ) );
			}
		}
		const whole: Status = {
			inserts: [ ...new Set( inserts ) ],
			deletes: [ ...new Set( deletes ) ],
			formats: [],
		};
		const cache = new Map< Token[ 'marks' ], Status >();
		const status = ( { marks }: Token ): Status => {
			let result = cache.get( marks );
			if ( ! result ) {
				result = {
					inserts: [ ...whole.inserts ],
					deletes: [ ...whole.deletes ],
					formats: [],
				};
				for ( const mark of marks ) {
					const suggestion = suggestionOf( mark );
					if ( suggestion ) {
						const list = {
							add: result.inserts,
							del: result.deletes,
							format: result.formats,
						}[ suggestion.kind as 'add' | 'del' | 'format' ];
						list?.push( identity( suggestion.id ) );
					}
				}
				cache.set( marks, result );
			}
			return result;
		};
		return { whole, status };
	}

	private originalText(): Originals {
		const { doc, index, leaves } = this.opened;
		return ( this.formerText ??= new Originals(
			this.texts( this.undecided ),
			this.undecided.index === index
				? undefined
				: () => this.texts( { doc, index, leaves } )
		) );
	}

	/**
	 * The text blocks of a file, with their paragraphs.
	 * @param state
	 * @param state.doc
	 * @param state.index
	 * @param state.leaves
	 */
	private texts( {
		doc,
		index,
		leaves,
	}: Pick< State, 'doc' | 'index' | 'leaves' > ): BaseParagraph[] {
		const tables = new Map< string | undefined, Table >();
		for ( const block of doc.blocks ) {
			if ( block.type === 'table' ) {
				tables.set( block.key, block );
			}
		}
		return leaves.flatMap( ( leaf ) => {
			const node = index.nodes.get( leaf.key ?? '' );
			const elements =
				index.joined.get( leaf.key ?? '' ) ?? ( node ? [ node ] : [] );
			const table = tables.get( leaf.key );
			if ( leaf.kind === 'table' && table ) {
				return textsOf(
					table,
					index.nodes,
					sourcedAttributes( leaf.block )
				);
			}
			return leaf.kind === 'text' && elements.length
				? {
						source:
							elements.length > 1
								? joinSource( elements )
								: elements[ 0 ],
						tokens: leaf.tokens,
						status: this.statusOf( leaf, String ).status,
						kept: true,
					}
				: [];
		} );
	}

	/**
	 * What a block said when the file was imported.
	 * @param leaf
	 */
	private formerOf( leaf: Leaf ): FormerText | undefined {
		this.places ??= new Map( this.after.map( ( item, i ) => [ item, i ] ) );
		if ( ! this.shownByKey ) {
			this.shownByKey = new Map();
			for ( const item of this.shown ) {
				addTo( this.shownByKey, item.key, item );
			}
		}
		const key = this.shownKeys[ this.places.get( leaf ) ?? -1 ];
		// A block can be there as it was and as somebody proposed it.
		const versions = ( ( key && this.shownByKey.get( key ) ) || [] )
			.map( ( { tokens } ) => {
				const former = formerText( tokens, leaf.tokens );
				const size = tokens.length + leaf.tokens.length;
				return { former, share: former.kept / size };
			} )
			.sort( ( a, b ) => b.share - a.share );
		return versions[ 0 ]?.former;
	}

	private aboutLeaf( leaf: Leaf ) {
		return {
			anchors: this.anchors.get( leaf ),
			former: () => this.formerOf( leaf ),
			isHeading: !! leaf.format.heading,
		};
	}

	/** Replacements that turn the source into the new document. */
	private writeBody(): Splice[] {
		const { index } = this.state;
		const part = index.documentPart;
		const { root } = index.parts[ part ];
		const body = child( root, 'w:body' )!;
		const pen = this.pen( part );
		const { joined } = this.context( part );
		const identities = this.identities();
		const baseId = ( id: number ) => identities.get( id ) ?? `s${ id }`;
		const nextId = this.identityOf;
		const base = ( segment: Segment ) => {
			const [ leaf ] = segment.leaves;
			return {
				source: segment.joined ?? segment.elements[ 0 ],
				tokens: leaf.tokens,
				status: this.statusOf( leaf, baseId ).status,
				kept: true,
			};
		};
		const splices: Splice[] = [];
		const [ first ] = childElements( body );
		let at = first?.start ?? body.innerStart;
		if ( ! first && body.innerEnd === body.end ) {
			// `<w:body/>`
			splices.push( {
				start: body.start,
				end: body.end,
				text: `<${ this.writer.prefix }body>`,
			} );
			at = body.end;
			splices.push( {
				start: body.end,
				end: body.end,
				text: '',
			} );
		}
		const place = ( text: string ) => {
			if ( text ) {
				splices.push( { start: at, end: at, text } );
			}
		};
		const replace = ( elements: XmlElement[], text: string ) => {
			if ( elements.length > 1 && joined.has( elements[ 0 ] ) ) {
				splices.push( {
					start: elements[ 0 ].start,
					end: elements[ elements.length - 1 ].end,
					text,
				} );
				return;
			}
			elements.forEach( ( { start, end }, i ) =>
				splices.push( { start, end, text: i ? '' : text } )
			);
		};
		const remove = ( elements: XmlElement[] ) =>
			elements.forEach( ( element ) =>
				splices.push( {
					start: element.start,
					end: element.end,
					text: pen.remnant( element ),
				} )
			);
		const claimed = new Set( this.items.map( ( { segment } ) => segment ) );
		let nextSegment = 0;
		/**
		 * Removes the segments up to one, or hands out the simple ones.
		 * @param to
		 */
		const dropped = ( to: number ): Segment[] => {
			const pool: Segment[] = [];
			for ( ; nextSegment < to; nextSegment++ ) {
				if ( claimed.has( nextSegment ) ) {
					continue;
				}
				const segment = this.segments[ nextSegment ];
				if (
					segment.kind === 'text' &&
					segment.isSimple &&
					! segment.elements.some( ( element ) =>
						pen.remnant( element )
					)
				) {
					pool.push( segment );
				} else {
					remove( segment.elements );
					this.removeChunk( segment );
				}
			}
			return pool;
		};

		let run: Item[] = [];
		const flush = ( to: number ) => {
			const pool = dropped( to );
			for ( const { segment } of run ) {
				if ( segment !== undefined ) {
					pool.push( this.segments[ segment ] );
				}
			}
			pool.sort(
				( a, b ) => a.elements[ 0 ].start - b.elements[ 0 ].start
			);
			const next = run.flatMap( ( item ) => {
				const { leaves, segment, isRemarked, carries, lent, idle } =
					item;
				return leaves.map( ( leaf, i ) => ( {
					leaf,
					carries,
					lent,
					idle,
					isRemarked: isRemarked && ! i,
					segment:
						segment !== undefined && ! i
							? this.segments[ segment ]
							: undefined,
					model:
						segment === undefined
							? undefined
							: this.segments[ segment ],
				} ) );
			} );
			const contents: string[] = [];
			const write = ( sources: Segment[], places: number[] ) => {
				const written = writeRuns(
					sources.map( ( segment ) => ( {
						...base( segment ),
						kept: next.some(
							( item ) =>
								item.segment === segment ||
								hasLabelsOf( item.leaf, segment )
						),
					} ) ),
					places.map( ( i ) => {
						const { leaf, segment } = next[ i ];
						return {
							tokens: leaf.tokens,
							status: this.statusOf( leaf, nextId ).status,
							...this.aboutLeaf( leaf ),
							...( segment && {
								base: sources.indexOf( segment ),
							} ),
						};
					} ),
					this.context( part )
				);
				places.forEach( ( position, i ) => {
					contents[ position ] = written[ i ];
				} );
			};
			// Text that stays where it is lends nothing to other blocks, and a
			// new block takes nothing from them because of a word or two.
			let rest = [ ...pool ];
			const open: number[] = [];
			next.forEach( ( { leaf, segment }, i ) => {
				if ( segment && sameWords( segment.leaves[ 0 ], leaf ) ) {
					write( [ segment ], [ i ] );
					rest = rest.filter( ( item ) => item !== segment );
				} else {
					open.push( i );
				}
			} );
			const old = rest.flatMap( ( { leaves } ) => leaves[ 0 ].tokens );
			const joint = open.filter( ( i ) => {
				const { leaf, model } = next[ i ];
				if ( model || shareOf( leaf.tokens, old ) >= 0.5 ) {
					return true;
				}
				write( [], [ i ] );
				return false;
			} );
			if ( joint.length ) {
				write( rest, joint );
			}
			next.forEach( ( item, i ) => {
				const {
					leaf,
					segment,
					model,
					isRemarked,
					carries,
					lent,
					idle,
				} = item;
				const own = this.statusOf( carries ?? leaf, nextId ).whole;
				const previous = ( segment ?? model )?.leaves[ 0 ];
				const xml = pen.paragraph( leaf, contents[ i ], {
					status: own,
					element: segment?.joined ?? segment?.elements[ 0 ],
					base: previous,
					baseStatus:
						previous && this.statusOf( previous, baseId ).whole,
					model: model?.elements[ 0 ],
					isRemarked,
					lent,
					idle,
				} );
				if ( segment ) {
					replace( segment.elements, xml );
					at = segment.elements[ segment.elements.length - 1 ].end;
				} else {
					place( xml );
				}
			} );
			for ( const segment of pool ) {
				if ( ! next.some( ( item ) => item.segment === segment ) ) {
					this.reportUnseen( segment );
					remove( segment.elements );
				}
			}
			run = [];
		};

		this.items.forEach( ( item, position ) => {
			const { state, leaves } = item;
			const segment =
				item.segment === undefined
					? undefined
					: this.segments[ item.segment ];
			const isTable = leaves[ 0 ].kind === 'table';
			if (
				! isTable &&
				( state === 'new' ||
					( state === 'edited' && segment!.isSimple ) )
			) {
				run.push( item );
				return;
			}
			const following = this.items
				.slice( position )
				.find(
					( other ) =>
						other.segment !== undefined && other.state !== 'moved'
				);
			flush( following?.segment ?? nextSegment );
			if ( state === 'moved' ) {
				this.move( item, segment!, { place, replace, remove }, base );
				return;
			}
			if ( ! segment ) {
				const [ leaf ] = leaves;
				place(
					this.tables( part ).create(
						sourcedAttributes( leaf.block ),
						proposalOf( leaf ),
						this.statusOf( leaf, nextId ).whole
					)
				);
				// Two tables in a row would become one.
				if (
					this.items[ position + 1 ]?.leaves[ 0 ].kind === 'table'
				) {
					place( `<${ this.writer.prefix }p/>` );
				}
				return;
			}
			nextSegment = item.segment! + 1;
			if ( ! segment.elements.length || segment.isOpaque ) {
				if ( state === 'edited' ) {
					this.lose(
						'label-edit',
						'A label stands for something WordPress cannot show. An edit in it is not written to the file.'
					);
				}
				at = segment.elements[ 0 ]?.end ?? at;
				return;
			}
			if ( state === 'edited' && segment.table ) {
				const texts = this.tables( part ).edit(
					segment.table,
					this.sectionsOf( segment.leaves[ 0 ] ),
					sourcedAttributes( leaves[ 0 ].block ),
					proposalOf( leaves[ 0 ] ),
					this.statusOf( leaves[ 0 ], nextId ).whole
				);
				segment.elements.forEach( ( { start, end }, i ) =>
					splices.push( { start, end, text: texts[ i ] } )
				);
			} else if ( state === 'edited' ) {
				// Without suggestions, more than one block means a split.
				this.rewrite( item, segment, replace );
			}
			at = segment.elements[ segment.elements.length - 1 ].end;
		} );
		flush( this.segments.length );
		if ( ! first && body.innerEnd === body.end ) {
			splices.push( {
				start: body.end,
				end: body.end,
				text: `</${ this.writer.prefix }body>`,
			} );
		}
		return keepTablesApart( body, splices );
	}

	/**
	 * Writes blocks anew in the place of what they came from: paragraphs that
	 * are still tied together, or an embedded file.
	 * @param root0
	 * @param root0.leaves
	 * @param segment
	 * @param replace
	 */
	private rewrite(
		{ leaves }: Item,
		segment: Segment,
		replace: ( elements: XmlElement[], text: string ) => void
	) {
		const part = this.state.index.documentPart;
		if ( segment.chunk ) {
			replace( segment.elements, this.writeOut( leaves, segment ) );
			return;
		}
		const pen = this.pen( part );
		const contents = writeRuns(
			[],
			leaves.map( ( leaf ) => ( {
				tokens: leaf.tokens,
				status: this.statusOf( leaf, String ).status,
				...this.aboutLeaf( leaf ),
			} ) ),
			this.context( part )
		);
		replace(
			segment.elements,
			leaves
				.map( ( leaf, i ) =>
					pen.paragraph( leaf, contents[ i ], {
						status: this.statusOf( leaf, String ).whole,
						base: segment.leaves[ 0 ],
						model: segment.elements[ 0 ],
					} )
				)
				.join( '' )
		);
	}

	/**
	 * Blocks of an embedded file as paragraphs of this one. The embedded file
	 * goes, or its text would be there twice.
	 * @param leaves
	 * @param segment
	 */
	private writeOut( leaves: Leaf[], segment: Segment ): string {
		const part = this.state.index.documentPart;
		const pen = this.pen( part );
		this.removeChunk( segment );
		return leaves
			.map( ( leaf, i ) => {
				const { whole, status } = this.statusOf( leaf, String );
				if ( leaf.kind === 'table' ) {
					return `${ this.tables( part ).create(
						sourcedAttributes( leaf.block ),
						proposalOf( leaf ),
						whole
					) }${
						i === leaves.length - 1
							? ''
							: `<${ this.writer.prefix }p/>`
					}`;
				}
				const [ content ] = writeRuns(
					[],
					[
						{
							tokens: leaf.tokens,
							status,
							...this.aboutLeaf( leaf ),
						},
					],
					this.context( part )
				);
				return pen.paragraph( leaf, content, { status: whole } );
			} )
			.join( '' );
	}

	private removeChunk( { chunk, elements }: Segment ) {
		if ( chunk ) {
			this.lose(
				'embedded-file',
				'The post shows the text of a file that is embedded in the Word file. You changed it, so it is ordinary text of the Word file now, without the formatting of the embedded file.'
			);
		}
		const id = chunk && attr( elements[ 0 ], 'r:id' );
		if ( id ) {
			this.openedChunks.add( id );
			this.writer.unrelate( id );
		}
	}

	/**
	 * Rows with changes, as they are before these are taken out.
	 * @param conflicts The changes that are taken out.
	 */
	private rememberRows( conflicts: Map< XmlElement, Decision > ) {
		const { nodes } = this.state.index;
		const identities = this.identities();
		for ( const { segment } of this.items ) {
			const { table, leaves } = this.segments[ segment ?? -1 ] ?? {};
			if ( table && leaves?.length === 1 ) {
				appendAll(
					this.formerRows,
					formerRowsOf(
						table,
						nodes,
						this.sectionsOf( leaves[ 0 ] ),
						this.statusOf(
							leaves[ 0 ],
							( id ) => identities.get( id ) ?? `s${ id }`
						).whole
					).filter( ( { source } ) =>
						[ ...descendants( source ) ].some( ( item ) =>
							conflicts.has( item )
						)
					)
				);
			}
		}
	}

	private tables( part: string ): TableWriter {
		return new TableWriter(
			this.context( part ),
			this.state.index.nodes,
			this.formerRows,
			( code, message, changes ) => {
				if ( ! changes ) {
					this.lose( code, message );
					return;
				}
				changes.forEach( ( change ) =>
					this.told.add( nameOf( change ) )
				);
				// Every one names other people.
				const key = `${ code } ${ message }`;
				this.losses.set( key, {
					severity: 'lost',
					code,
					message,
					count: ( this.losses.get( key )?.count ?? 0 ) + 1,
				} );
			}
		);
	}

	/**
	 * Paragraphs or a table in another place.
	 * @param root0
	 * @param root0.leaves
	 * @param root0.isRemarked
	 * @param segment
	 * @param root1
	 * @param root1.place
	 * @param root1.replace
	 * @param root1.remove
	 * @param base
	 */
	private move(
		{ leaves, isRemarked }: Item,
		segment: Segment,
		{
			place,
			replace,
			remove,
		}: {
			place: ( text: string ) => void;
			replace: ( elements: XmlElement[], text: string ) => void;
			remove: ( elements: XmlElement[] ) => void;
		},
		base: ( segment: Segment ) => {
			source: XmlElement;
			tokens: Token[];
			status: ( token: Token ) => Status;
			kept: boolean;
		}
	) {
		const part = this.state.index.documentPart;
		const pen = this.pen( part );
		const [ leaf ] = leaves;
		const marker = leaf.markers.find(
			( { type } ) => type === 'pending-move'
		);
		const id = marker && String( marker.commentId );
		const { elements } = segment;
		if ( ! id || segment.chunk ) {
			if (
				isRemarked &&
				segment.isSimple &&
				leaves.length === 1 &&
				! elements.some( ( element ) =>
					child( child( element, 'w:pPr' ), 'w:sectPr' )
				)
			) {
				const { status, whole } = this.statusOf(
					leaf,
					this.identityOf
				);
				const [ content ] = writeRuns(
					[ base( segment ) ],
					[
						{
							tokens: leaf.tokens,
							status,
							...this.aboutLeaf( leaf ),
							base: 0,
						},
					],
					this.context( part )
				);
				place(
					pen.paragraph( leaf, content, {
						status: whole,
						element: segment.joined ?? elements[ 0 ],
						base: segment.leaves[ 0 ],
						isRemarked,
					} )
				);
			} else if ( sameLeaves( segment.leaves, leaves ) ) {
				place(
					elements
						.map( ( element ) => pen.withoutSection( element ) )
						.join( '' )
				);
			} else if ( segment.chunk ) {
				place( this.writeOut( leaves, segment ) );
			} else if ( segment.table ) {
				place(
					this.tables( part )
						.edit(
							segment.table,
							this.sectionsOf( segment.leaves[ 0 ] ),
							sourcedAttributes( leaf.block ),
							proposalOf( leaf ),
							this.statusOf( leaf, this.identityOf ).whole
						)
						.join( '' )
				);
			} else {
				const contents = writeRuns(
					[ base( segment ) ],
					leaves.map( ( item, i ) => ( {
						tokens: item.tokens,
						status: this.statusOf( item, this.identityOf ).status,
						...this.aboutLeaf( item ),
						...( ! i && { base: 0 } ),
					} ) ),
					this.context( part )
				);
				place(
					leaves
						.map( ( item, i ) =>
							pen.paragraph( item, contents[ i ], {
								status: this.statusOf( item, this.identityOf )
									.whole,
								base: segment.leaves[ 0 ],
								model: elements[ 0 ],
							} )
						)
						.join( '' )
				);
			}
			remove( elements );
			return;
		}
		if ( segment.table ) {
			const now = sourcedAttributes( leaf.block );
			const before = sourcedAttributes( segment.leaves[ 0 ].block );
			const writer = this.tables( part );
			replace(
				elements,
				writer
					.edit( segment.table, before, before, undefined, {
						...NONE,
						deletes: [ id ],
					} )
					.join( '' )
			);
			place(
				writer
					.edit( segment.table, before, now, undefined, {
						...NONE,
						inserts: [ id ],
					} )
					.join( '' )
			);
			return;
		}
		const old = base( segment );
		const former = segment.leaves[ 0 ];
		const without: Leaf = {
			...leaf,
			markers: leaf.markers.filter( ( item ) => item !== marker ),
		};
		const write = ( own: Leaf, side: 'from' | 'to' ) => {
			const extra: Status = {
				inserts: side === 'to' ? [ id ] : [],
				deletes: side === 'from' ? [ id ] : [],
				formats: [],
			};
			const { status, whole } = this.statusOf( own, this.identityOf );
			const join = ( a: Status, b: Status ): Status => ( {
				inserts: [ ...a.inserts, ...b.inserts ],
				deletes: [ ...a.deletes, ...b.deletes ],
				formats: [ ...a.formats, ...b.formats ],
			} );
			const [ content ] = writeRuns(
				[ { ...old, kept: side === 'from' } ],
				[
					{
						tokens: own.tokens,
						status: ( token ) => join( extra, status( token ) ),
						base: 0,
						...( side === 'to' && this.aboutLeaf( leaf ) ),
					},
				],
				this.context( part )
			);
			return pen.moved(
				pen.paragraph( own, content, {
					status: join( extra, whole ),
					element:
						side === 'from'
							? ( segment.joined ?? elements[ 0 ] )
							: undefined,
					base: former,
					model: elements[ 0 ],
				} ),
				side,
				id,
				this.context( part ).revision( id )
			);
		};
		replace(
			elements,
			write( { ...former, markers: without.markers }, 'from' )
		);
		place( write( without, 'to' ) );
	}

	/** Writes edited footnotes of the file. */
	private editFootnotes() {
		const { imported, doc, index } = this.state;
		const now = new Map(
			this.input.footnotes.map( ( { id, content } ) => [ id, content ] )
		);
		const present = new Set< string >();
		for ( const leaf of this.after ) {
			for ( const text of [
				JSON.stringify( leaf.block.attrs ),
				...leaf.block.innerContent,
			] ) {
				for ( const [ id ] of ( text ?? '' ).matchAll(
					/docx-fn-[\w-]+/g
				) ) {
					present.add( id.replace( /-link$/, '' ) );
				}
			}
		}
		const seen = new Set< string >();
		const splices = new Map< string, Splice[] >();
		for ( const { id, content } of imported.footnotes ) {
			const key = noteKey( id );
			const candidates = [ ...now.keys() ].filter(
				( other ) => noteKey( other ) === key && present.has( other )
			);
			// An id for each version of a note: only an exact match is safe.
			const match =
				candidates.length === 1
					? candidates[ 0 ]
					: candidates.find( ( other ) => other === id );
			if ( match === undefined || seen.has( key ) ) {
				continue;
			}
			const text = now.get( match )!;
			if ( sameText( text, content ) ) {
				continue;
			}
			if ( /-[ra](?:-\d+)?$/.test( id ) && candidates.length > 1 ) {
				this.lose(
					'footnote-edit',
					'An edit in a footnote with tracked changes is not written to the file. Decide its suggestion first.'
				);
				continue;
			}
			seen.add( key );
			const [ , type, number ] = /^docx-fn-([ef])(.+)$/.exec( key )!;
			const kind = type === 'e' ? 'endnote' : 'footnote';
			const part = this.writer.find( `${ kind }s` );
			const body = doc.footnotes.find(
				( note ) => note.noteType === kind && note.id === number
			);
			if ( ! part || ! body ) {
				continue;
			}
			const paragraphs = body.blocks.flatMap( ( block ) =>
				block.type === 'paragraph'
					? this.sourcesOf( block.key ).elements
					: []
			);
			if ( paragraphs.length !== body.blocks.length ) {
				if (
					sameText( withoutBlanks( text ), withoutBlanks( content ) )
				) {
					continue;
				}
				this.lose(
					'footnote-edit-table',
					'An edit in a footnote that holds a table is not written to the file.'
				);
				continue;
			}
			for ( const splice of editLines(
				paragraphs,
				tokensOf( content ),
				plain( tokensOf( text ) ),
				NONE,
				this.context( part )
			) ) {
				addTo( splices, part, splice );
			}
		}
		for ( const [ part, own ] of splices ) {
			// New footnotes are appended, so earlier offsets still hold.
			const { source } = index.parts[ part ];
			const extra = this.writer.text( part );
			const edited = applySplices( source, own );
			if ( extra === source ) {
				this.writer.setText( part, edited );
				continue;
			}
			let shared = 0;
			while ( source[ shared ] === extra[ shared ] ) {
				shared++;
			}
			const added = extra.slice(
				shared,
				extra.length - ( source.length - shared )
			);
			this.writer.setText(
				part,
				edited.slice( 0, edited.length - ( source.length - shared ) ) +
					added +
					source.slice( shared )
			);
		}
	}

	// Comments.

	/** Finds the text new comments are about. */
	private placeComments() {
		for ( const note of this.comments.added ) {
			const id = this.comments.commentOf.get( note.id )!;
			const target =
				note.parent && this.notes.has( note.parent )
					? note.parent
					: note.id;
			const marked = this.after.flatMap( ( leaf ) => {
				const hits = leaf.tokens.flatMap( ( { marks }, i ) =>
					marks.some(
						( mark ) =>
							( commentNoteOf( mark ) ??
								suggestionOf( mark )?.id ) === target
					)
						? [ i ]
						: []
				);
				return hits.length
					? [
							{
								leaf,
								from: hits[ 0 ],
								to: hits[ hits.length - 1 ] + 1,
							},
						]
					: [];
			} );
			const places = marked.length
				? marked
				: this.after
						.filter(
							( leaf ) =>
								leaf.notes.includes( target ) ||
								notesIn( leaf ).has( target )
						)
						.map( ( leaf ) => ( {
							leaf,
							from: 0,
							to: leaf.tokens.length,
						} ) );
			if ( ! places.length && this.after.length ) {
				places.push( {
					leaf: this.after[ 0 ],
					from: 0,
					to: this.after[ 0 ].tokens.length,
				} );
				this.lose(
					'comment-anchor',
					'A comment whose text is gone is attached to the first paragraph.'
				);
			}
			const start = places[ 0 ];
			const end = places[ places.length - 1 ];
			if ( ! start ) {
				continue;
			}
			const add = (
				leaf: Leaf,
				at: number,
				xml: string,
				side: 'start' | 'end'
			) => {
				if ( leaf.kind === 'table' ) {
					this.tableAnchors.push( { leaf, [ side ]: xml } );
					return;
				}
				addTo( this.anchors, leaf, { at, xml } );
				const item = this.items.find( ( { leaves } ) =>
					leaves.includes( leaf )
				);
				if ( item?.state === 'same' ) {
					item.state = 'edited';
				}
			};
			add(
				start.leaf,
				start.from,
				this.comments.startXml( id ),
				'start'
			);
			add( end.leaf, end.to, this.comments.endXml( id ), 'end' );
		}
	}

	/**
	 * Puts comments on tables around their text.
	 * @param part
	 */
	private commentTables( part: string ) {
		const source = this.writer.text( part );
		const { index, doc } = readDocxWithSource(
			writePackage( this.writer.commit() )
		);
		const tables = doc.blocks.filter( ( { type } ) => type === 'table' );
		const leaves = this.after.filter( ( { kind } ) => kind === 'table' );
		const splices: Splice[] = [];
		for ( const { leaf, start, end } of this.tableAnchors ) {
			const table = tables[ leaves.indexOf( leaf ) ];
			const paragraphs = (
				table?.type === 'table'
					? tableElements( table, index.nodes )
					: []
			)
				.flatMap( ( element ) => [ ...descendants( element, 'w:p' ) ] )
				.filter( ( item ) => item.innerEnd !== item.end );
			if ( ! paragraphs.length ) {
				this.lose(
					'comment-table',
					'A comment on an empty table is not placed in the file.'
				);
				continue;
			}
			if ( start ) {
				const [ first ] = paragraphs;
				const at = child( first, 'w:pPr' )?.end ?? first.innerStart;
				splices.push( { start: at, end: at, text: start } );
			}
			if ( end ) {
				const at = paragraphs[ paragraphs.length - 1 ].innerEnd;
				splices.push( { start: at, end: at, text: end } );
			}
		}
		this.writer.setText( part, applySplices( source, splices ) );
	}

	/**
	 * Says which changes went with the block they were in.
	 * @param notes
	 */
	/**
	 * Tells of changes that went with the text they were in, by a decision on
	 * another change.
	 * @param nodes   Elements of each change.
	 * @param changes
	 * @param gone    Changes known to be gone.
	 * @param removed What the decisions took out.
	 */
	private reportGone(
		nodes: Map< string, XmlElement[] >,
		changes: Record< string, Change >,
		gone: Set< string >,
		removed: Set< XmlElement >
	) {
		const isGone = ( element: XmlElement, own?: XmlElement ) => {
			for (
				let at: XmlElement | undefined = element;
				at;
				at = at.parent
			) {
				if ( at !== own && removed.has( at ) ) {
					return true;
				}
			}
			return false;
		};
		for ( const [ id, elements ] of nodes ) {
			if (
				! this.decided.has( id ) &&
				elements.length &&
				elements.every( ( element ) => {
					const runs = [ ...descendants( element, 'w:r' ) ];
					return (
						isGone( element, element ) ||
						( runs.length &&
							runs.every( ( item ) => isGone( item, element ) ) )
					);
				} )
			) {
				gone.add( id );
			}
		}
		if ( ! gone.size ) {
			return;
		}
		const authors = new Set(
			[ ...gone ].map(
				( id ) => changes[ id ]?.author || 'an unnamed author'
			)
		);
		this.lose(
			'nested-change',
			`Some changes by ${ [ ...authors ].join(
				', '
			) } were in text that is gone after your decision, so they are gone too. Nobody decided them.`,
			gone.size
		);
	}

	/**
	 * Says when a paragraph that looked empty had something in it.
	 * @param root0
	 * @param root0.leaves
	 * @param root0.elements
	 */
	private reportUnseen( { leaves, elements }: Segment ) {
		if ( leaves.some( ( { tokens } ) => tokens.length ) ) {
			return;
		}
		const hidden = elements.filter( ( element ) =>
			[ ...descendants( element ) ].some(
				( node ) =>
					/^(?:w:(?:drawing|pict|object|fldChar|fldSimple)|m:oMath)$/.test(
						node.tag
					) ||
					( node.tag === 'w:br' &&
						/^(?:page|column)$/.test(
							attr( node, 'w:type' ) ?? ''
						) )
			)
		);
		if ( hidden.length ) {
			this.lose(
				'hidden-content',
				'An empty paragraph you removed had a page break, a field, an equation or a drawing in it that WordPress does not show. It is no longer in the Word file.',
				hidden.length
			);
		}
	}

	/**
	 * Labels stand for what WordPress cannot show, whatever they say.
	 * @param written
	 */
	private reportLabels( written: WordPressImport ) {
		const [ now, before, known ] = [
			this.input.content,
			written.content,
			this.importedContent,
		].map( ( content ) =>
			[
				...content.matchAll(
					/<small\b[^>]*\bdocx-placeholder\b[^>]*>(.*?)<\/small>/gs
				),
			].map( ( [ , text ] ) => text.replace( /<[^>]*>/g, '' ) )
		);
		const gone = now.filter( ( label ) => {
			const at = before.indexOf( label );
			if ( at >= 0 ) {
				before.splice( at, 1 );
			}
			return at < 0 && label.trim() && known.includes( label );
		} );
		if ( gone.length ) {
			this.lose(
				'hidden-content',
				'The post has labels that stand for something of the Word file, but in another place than before. What they stand for is no longer in the Word file.',
				gone.length
			);
		}
		// Those left have no label in the post any more.
		const edited = before.filter( ( label ) => known.includes( label ) );
		if ( edited.length && ! this.losses.has( 'label-edit' ) ) {
			this.lose(
				'label-edit',
				'A label stands for something WordPress cannot show. An edit in it is not written to the file.',
				edited.length
			);
		}
	}

	/** Says what was decided along with other changes. */
	private reportFollowed() {
		const groups = new Map< string, { text: string; count: number } >();
		for ( const { kind, author, decision } of this.followed ) {
			const name = CHANGE_NAMES[ kind ] ?? 'change';
			const key = `${ name }\n${ author }\n${ decision }`;
			const count = ( groups.get( key )?.count ?? 0 ) + 1;
			groups.set( key, {
				count,
				text: `${ count } ${ name }${ count > 1 ? 's' : '' } by ${
					author || 'an unnamed author'
				} ${
					count > 1 ? 'were' : 'was'
				} ${ decision } together with the other changes to the same table. The post did not show ${
					count > 1 ? 'them' : 'it'
				}.`,
			} );
		}
		for ( const [ key, { text, count } ] of groups ) {
			this.losses.set( `followed ${ key }`, {
				severity: 'preserved',
				code: 'followed-change',
				message: text,
				count,
			} );
		}
	}

	/**
	 * Remembers a change of the file that was no insertion or deletion of text,
	 * such as two paragraphs that were joined, and now is written as one.
	 * @param local
	 * @param suggestion
	 * @param text
	 */
	private noteRewritten(
		local: 'ins' | 'del',
		suggestion: string,
		text: string
	) {
		const { changeKinds } = this;
		const kinds = changeKinds.get( suggestion );
		const isSame =
			local === 'ins'
				? kinds?.has( 'insert' ) || kinds?.has( 'move-to' )
				: kinds?.has( 'delete' ) || kinds?.has( 'move-from' );
		if ( kinds && ! isSame ) {
			this.rewrittenText.add( quoted( text ) );
		}
	}

	/**
	 * Remembers how the text of paragraphs looks that are written anew.
	 * @param elements
	 */
	private rememberFormats( elements: XmlElement[] ) {
		for ( const element of elements ) {
			for ( const run of descendants( element, 'w:r' ) ) {
				for ( const item of [
					...childElements( child( run, 'w:rPr' ) ),
					...childElements( run, 'w:sym' ),
				] ) {
					// These two show nothing.
					if ( ! /^w:(?:rPrChange|lang|noProof)$/.test( item.tag ) ) {
						this.formats.add(
							item.src.slice( item.start, item.end )
						);
					}
				}
			}
		}
	}

	/**
	 * Says when a link or a cross-reference in the document has lost its target.
	 * @param document
	 * @param source
	 */
	private reportBookmarks( document: string, source: string ) {
		const namesIn = ( xml: string ) =>
			new Set(
				[
					...xml.matchAll(
						/<[\w.-]*:?bookmarkStart\b[^>]*?\b[\w.-]*:?name="([^"]*)"/g
					),
				].map( ( [ , name ] ) => name )
			);
		const left = namesIn( document );
		const gone = new Set(
			[ ...namesIn( source ) ].filter( ( name ) => ! left.has( name ) )
		);
		if ( ! gone.size ) {
			return;
		}
		const used = new Set< string >();
		for ( const [ , anchor, code ] of document.matchAll(
			/\banchor="([^"]*)"|<[\w.-]*:?instrText\b[^>]*>([^<]*)/g
		) ) {
			for ( const name of anchor
				? [ anchor ]
				: ( code ?? '' ).split( /[\s"]+/ ) ) {
				if ( gone.has( name ) ) {
					used.add( name );
				}
			}
		}
		if ( used.size ) {
			this.lose(
				'link-target',
				'A link or cross-reference points to text you moved or removed. The text it points to is no longer marked in the Word file.',
				used.size
			);
		}
	}

	private reportFormats( document: string ) {
		this.goneFormats = new Set(
			[ ...this.formats ].filter( ( xml ) => ! document.includes( xml ) )
		);
		const count = this.goneFormats.size;
		if ( count ) {
			this.lose(
				'text-format',
				'You edited blocks that a suggestion splits, joins or replaces as a whole, so their paragraphs are written anew in the Word file. Some formatting of their text that WordPress does not show is gone.',
				count
			);
		}
	}

	private reportRewritten() {
		if ( this.takenOver.size ) {
			this.lose(
				'mark-taken-over',
				`The end of a paragraph you added has a tracked change of somebody else, because the change is about the paragraph after it: ${ [
					...this.takenOver,
				]
					.slice( 0, 5 )
					.join( ', ' ) }.`,
				this.takenOver.size
			);
		}
		const { size } = this.rewrittenText;
		if ( size ) {
			const notice = rewrittenNotice( [ ...this.rewrittenText ], size );
			this.losses.set( notice.code, notice );
		}
	}

	/**
	 * Says when an edit took away changes that nobody decided.
	 * @param doc
	 * @param index
	 */
	private reportDropped( doc: DocxDocument, index: SourceIndex ) {
		const groupOf = ( { kind, author, date }: Change ) =>
			[
				// Text can be written as one change or as several.
				/^(?:paragraph|row|cell)-(?:insert|delete)$/.test( kind )
					? kind
					: kind.replace( /^move-(?:from|to)$/, '' ),
				author,
				date,
			].join( '\n' );
		const groupsOf = ( changes: Change[] ) => {
			const groups = new Map< string, number >();
			for ( const change of changes ) {
				const key = groupOf( change );
				groups.set( key, ( groups.get( key ) ?? 0 ) + 1 );
			}
			return groups;
		};
		const now = groupsOf( [
			...Object.values( doc.changes ),
			...markFormatsOf( index ),
		] );
		// Those of the formatting of a paragraph are not written anew.
		const isFormat = ( { kind }: Change ) => kind === 'paragraph-format';
		const former = Object.values( this.undecided.doc.changes );
		const authors = new Set< string >();
		const fewer = new Set< string >();
		let count = 0;
		for ( const [ key, before ] of groupsOf( [
			...Object.values( this.state.doc.changes ).filter(
				( change ) => ! isFormat( change )
			),
			...former.filter( isFormat ),
			...this.undecided.marks,
		] ) ) {
			const [ kind, author ] = key.split( '\n' );
			const left = now.get( key ) ?? 0;
			if ( kind && ( kind.includes( '-' ) ? left < before : ! left ) ) {
				count += before - left;
				fewer.add( key );
				authors.add( author || 'an unnamed author' );
			}
		}
		// One the post shows in another version of its block is still there.
		const isLost = this.lostChanges( index );
		const dropped = [ ...this.dropped ].filter( isLost );
		const faded = this.faded.filter( ( { word } ) =>
			( word.changeIds ?? [] ).some( isLost )
		);
		for ( const id of dropped ) {
			const { author } = this.opened.doc.changes[ id ];
			authors.add( author || 'an unnamed author' );
		}
		for ( const change of this.lostMarks ) {
			authors.add( attr( change, 'w:author' ) || 'an unnamed author' );
		}
		for ( const { author } of faded ) {
			authors.add( author || 'an unnamed author' );
		}
		count = Math.max(
			count,
			dropped.length + this.lostMarks.size + faded.length
		);
		if ( count && ! this.losses.has( 'nested-change' ) ) {
			this.lose(
				'nested-change',
				`Some changes by ${ [ ...authors ].join(
					', '
				) } were in paragraphs you changed or removed, so they are gone too. Nobody decided them.`,
				count
			);
			const { changeNodes } = this.opened.index;
			for ( const change of [
				...this.lostMarks,
				...[
					...dropped,
					...faded.flatMap( ( { word } ) => word.changeIds ?? [] ),
				].flatMap( ( id ) => changeNodes.get( id ) ?? [] ),
			] ) {
				this.told.add( nameOf( change ) );
			}
			const names = new Set(
				[ ...index.changeNodes.values() ].flat().map( nameOf )
			);
			for ( const change of Object.values( this.opened.doc.changes ) ) {
				for ( const node of fewer.has( groupOf( change ) )
					? ( changeNodes.get( change.id ) ?? [] )
					: [] ) {
					if ( ! names.has( nameOf( node ) ) ) {
						this.told.add( nameOf( node ) );
					}
				}
			}
		}
	}

	/**
	 * Tells which undecided changes of the original the file has less of.
	 * @param now The file as it was written.
	 */
	private lostChanges( now: SourceIndex ): ( id: string ) => boolean {
		type Piece = [ key: string, text: string ];
		const pieceOf = ( node: XmlElement ): Piece => [
			[
				// Text that was moved can be inserted or deleted text now.
				node.tag
					.replace( 'w:moveFrom', 'w:del' )
					.replace( 'w:moveTo', 'w:ins' ),
				attr( node, 'w:author' ),
				attr( node, 'w:date' ),
			].join( '\n' ),
			textContent(
				node.tag === 'w:rPrChange'
					? ( node.parent?.parent ?? node )
					: node
			),
		];
		const { changeNodes } = this.opened.index;
		const [ before, after ] = [
			[ ...changeNodes ].flatMap( ( [ id, nodes ] ) =>
				this.decided.has( id ) ? [] : nodes
			),
			[ ...now.changeNodes.values() ].flat(),
		].map( ( nodes ) => {
			const pieces = new Map< string, string[] >();
			for ( const node of nodes ) {
				const [ key, text ] = pieceOf( node );
				addTo( pieces, key, text );
			}
			return pieces;
		} );
		return ( id ) =>
			( changeNodes.get( id ) ?? [] ).some( ( node ) => {
				const [ key, text ] = pieceOf( node );
				const [ was, is ] = [ before, after ].map(
					( pieces ) => pieces.get( key ) ?? []
				);
				const same = ( pieces: string[] ) =>
					pieces.filter( ( piece ) => piece === text ).length;
				// One piece can be written as several, or several as one.
				const within = ( pieces: string[] ) =>
					pieces.join( '' ).split( text ).length;
				return (
					same( is ) < same( was ) &&
					( ! text || within( is ) < within( was ) )
				);
			} );
	}

	/**
	 * Says when text that was moved is now deleted here and inserted there.
	 * @param doc
	 */
	private reportMoves( doc: DocxDocument ) {
		const now = movesOf( doc );
		let count = 0;
		for ( const [ key, before ] of this.moves ) {
			count += Math.max( 0, before - ( now.get( key ) ?? 0 ) );
		}
		if ( count ) {
			this.lose(
				'move-split',
				'Text marked as moved was edited. In the Word file it is a deletion in one place and an insertion in the other, by the same author.',
				count
			);
		}
	}

	/**
	 * Says which tracked changes nobody could decide in WordPress.
	 * @param doc
	 * @param imported
	 * @param index
	 */
	private reportHidden(
		doc: DocxDocument,
		imported: WordPressImport,
		index: SourceIndex
	) {
		const shown = new Set(
			imported.notes.flatMap( ( { word } ) => word.changeIds ?? [] )
		);
		const groups = new Map<
			string,
			{ kind: string; author: string; count: number }
		>();
		for ( const change of Object.values( doc.changes ) ) {
			const { id, kind, author } = change;
			if ( shown.has( id ) && this.wasSeen( change ) ) {
				continue;
			}
			const name = CHANGE_NAMES[ kind ] ?? 'change';
			const key = `${ name }\n${ author }`;
			const group = groups.get( key ) ?? { kind: name, author, count: 0 };
			group.count++;
			groups.set( key, group );
		}
		// Changes in text boxes, field codes and the like are not even read.
		const known = new Set( [ ...index.changeNodes.values() ].flat() );
		const unread = new Map< string, Set< string > >();
		const visit = ( { children }: XmlElement ) => {
			for ( const node of children ) {
				if (
					node.type !== 'element' ||
					// Another version of what stands before it.
					/^(?:mc:Fallback|w:[rp]PrChange)$/.test( node.tag )
				) {
					continue;
				}
				if (
					/^w:(?:ins|del|moveFrom|moveTo)$/.test( node.tag ) &&
					childElements( node ).length &&
					! known.has( node )
				) {
					const author = attr( node, 'w:author' ) ?? '';
					unread.set(
						author,
						( unread.get( author ) ?? new Set() ).add(
							attr( node, 'w:id' ) ?? ''
						)
					);
				}
				visit( node );
			}
		};
		visit( index.parts[ index.documentPart ].root );
		for ( const [ author, ids ] of unread ) {
			groups.set( `unread ${ author }`, {
				kind: 'change',
				author,
				count: ids.size,
			} );
		}
		for ( const [ key, { kind, author, count } ] of groups ) {
			this.losses.set( `undecided ${ key }`, {
				severity: 'preserved',
				code: 'undecided-change',
				message: `${ count } ${ kind }${ count > 1 ? 's' : '' } by ${
					author || 'an unnamed author'
				} ${
					count > 1 ? 'are' : 'is'
				} still undecided in the Word file. The post did not show ${
					count > 1 ? 'them' : 'it'
				}.`,
				count,
			} );
		}
	}

	/**
	 * Has lists start with the numbers and in the style set in the post. Lists
	 * after them keep the numbers they had.
	 * @param bytes
	 */
	private numberLists( bytes: Uint8Array ): Uint8Array {
		this.numbering = new ListNumbering(
			this.after,
			this.shownKeys,
			this.shown,
			this.state.leaves
		);
		const { numbering, writer } = this;
		if ( ! numbering.isNeeded ) {
			return bytes;
		}
		const leavesOf = ( file: Uint8Array ) =>
			flatten( this.files.read( file ).imported.content ).leaves;
		let result = bytes;
		// Every list once, and the one after it that has to keep its number.
		for ( let left = 2 * this.after.length; left > 0; left-- ) {
			const next = numbering.next( leavesOf( result ) );
			if ( ! next ) {
				break;
			}
			const { doc, index } = this.files.read( result );
			const parts = renumber( doc, index, next );
			if ( ! parts ) {
				numbering.fail();
				continue;
			}
			const before = Object.keys( parts ).map(
				( part ) => [ part, writer.text( part ) ] as const
			);
			if ( before.length ) {
				for ( const [ part, text ] of Object.entries( parts ) ) {
					writer.setText( part, text );
				}
				const changed = writePackage( writer.commit() );
				if ( ! numbering.isDone( leavesOf( changed ) ) ) {
					before.forEach( ( [ part, text ] ) =>
						writer.setText( part, text )
					);
					writer.commit();
					numbering.fail();
					continue;
				}
				result = changed;
			}
			numbering.finish();
		}
		return result;
	}

	/**
	 * Says which numbers and settings of the post the file does not have.
	 * @param written
	 */
	private reportSettings( written: WordPressImport ) {
		const { unwritten, others } = this.numbering.report(
			flatten( written.content ).leaves
		);
		const some = ( names: string[] ) =>
			names.slice( 0, 5 ).join( '; ' ) +
			( names.length > 5 ? `; and ${ names.length - 5 } more` : '' );
		if ( unwritten.length ) {
			this.lose(
				'list-start',
				`The start number or number style of a list could not be written to the Word file. These lists have other numbers there: ${ some(
					unwritten
				) }.`,
				unwritten.length
			);
		}
		if ( others.length ) {
			this.lose(
				'list-number',
				`Word counts list items on from the list before, so some have another number in the Word file than here: ${ some(
					others
				) }. To change that, set the start number of the list.`,
				others.length
			);
		}
		const settings = unwrittenSettings(
			this.input.content,
			this.importedContent
		);
		if ( settings.size ) {
			this.lose(
				'block-settings',
				`Some settings in the post are not in the Word file: ${ [
					...settings.keys(),
				].join( ', ' ) }.`,
				[ ...settings.values() ].reduce( ( a, b ) => a + b )
			);
		}
	}

	private reportLinks() {
		const { refused } = this.links;
		if ( refused.size ) {
			const some = [ ...refused.keys() ]
				.slice( 0, 5 )
				.map( ( href ) =>
					href.length > 60 ? `${ href.slice( 0, 59 ) }…` : href
				);
			const more = refused.size - some.length;
			this.lose(
				'link-address',
				`Some links are ordinary text in the Word file: ${ some.join(
					', '
				) }${
					more ? ` and ${ more } more` : ''
				}. Only full web, FTP, email and phone addresses and links within the document are exported.`,
				[ ...refused.values() ].reduce( ( a, b ) => a + b )
			);
		}
	}

	/**
	 * Names what was in the file and Word loads or runs when it opens it.
	 * @param doc
	 * @param pkg
	 */
	private reportExternal( doc: DocxDocument, pkg: OpcPackage ) {
		const { source } = this.input;
		if ( ! source ) {
			return;
		}
		const partsOf = ( file: OpcPackage ) =>
			[ file, ...embeddedFiles( file ) ].flatMap( externalParts );
		const now = partsOf( pkg );
		if ( now.length ) {
			// Pictures the post adds have a notice of their own.
			const before = new Set(
				partsOf( this.files.read( source ).index.package ).map(
					( { kind, target } ) => `${ kind } ${ target }`
				)
			);
			const external = externalNotice(
				now.filter( ( { kind, target } ) =>
					before.has( `${ kind } ${ target }` )
				)
			);
			if ( external ) {
				this.losses.set( external.code, external );
			}
		}
		const macros = doc.losses.find( ( { code } ) => code === 'macros' );
		if ( macros ) {
			this.losses.set( macros.code, { ...macros } );
		}
	}

	/**
	 * Compares the finished file with the original once more, without what the
	 * writer knows about its own work.
	 * @param bytes
	 */
	check( bytes: Uint8Array ): Loss[] {
		const { source } = this.input;
		if ( ! source || bytes === source ) {
			return [];
		}
		const { index, doc, imported } = this.opened;
		const keys = new Map< XmlElement, string >();
		for ( const [ key, node ] of index.nodes ) {
			keys.set( node, key );
		}
		for ( const [ key, nodes ] of index.joined ) {
			nodes.forEach( ( node ) => keys.set( node, key ) );
		}
		const changes = new Map< XmlElement, string >();
		for ( const [ id, nodes ] of index.changeNodes ) {
			nodes.forEach( ( node ) => changes.set( node, id ) );
		}
		const looksOf = ( leaves: Leaf[], keyAt: ( i: number ) => unknown ) => {
			const result = new Map< unknown, Set< string > >();
			leaves.forEach( ( { format, markers }, i ) => {
				const { heading, align, list, quote, caption } = format;
				const key = keyAt( i );
				const looks = result.get( key ) ?? new Set();
				looks.add(
					JSON.stringify( [
						heading,
						align,
						list && [ list.ordered, list.level ],
						quote,
						caption,
						markers.map( ( { after } ) => after ),
					] )
				);
				result.set( key, looks );
			} );
			return result;
		};
		const was = looksOf( this.shown, ( i ) => this.shown[ i ].key );
		const is = looksOf( this.after, ( i ) => this.shownKeys[ i ] );
		const signaturesOf = (
			leaves: Leaf[],
			keyAt: ( i: number ) => string | undefined
		) => {
			const result = new Map< string | undefined, string >();
			leaves.forEach( ( { signature }, i ) => {
				const key = keyAt( i );
				result.set( key, ( result.get( key ) ?? '' ) + signature );
			} );
			return result;
		};
		const signed = signaturesOf( this.shown, ( i ) => this.shown[ i ].key );
		const signedNow = signaturesOf(
			this.after,
			( i ) => this.shownKeys[ i ]
		);
		/**
		 * The key of the block an element is in.
		 * @param node
		 */
		const blockOf = ( node: XmlElement ) => {
			let at: XmlElement | undefined = node;
			while ( at && ! signed.has( keys.get( at ) ) ) {
				at = at.parent;
			}
			return at && keys.get( at );
		};
		const present = new Set< unknown >( this.shownKeys );
		const left = {
			gone: new Set< XmlElement >(),
			same: new Set< XmlElement >(),
			shaped: new Set< XmlElement >(),
		};
		const leafOf = new Map(
			this.shown.map( ( leaf ) => [ leaf.key, leaf ] )
		);
		const tables = new Map(
			doc.blocks.flatMap( ( block ) =>
				block.type === 'table' ? [ [ block.key, block ] ] : []
			)
		);
		this.after.forEach( ( { kind, block }, i ) => {
			const key = this.shownKeys[ i ] ?? '';
			const table = tables.get( key );
			const before = leafOf.get( key );
			if ( kind === 'table' && table && before?.kind === 'table' ) {
				rowsLeft(
					table,
					index.nodes,
					sourcedAttributes( before.block ),
					sourcedAttributes( block ),
					left
				);
			}
		} );
		/**
		 * The closest row or cell around an element that is in a set.
		 * @param node
		 * @param set
		 */
		const isIn = ( node: XmlElement, set: Set< XmlElement > ) => {
			let at: XmlElement | undefined = node;
			while ( at && ! set.has( at ) ) {
				at = at.parent;
			}
			return !! at;
		};
		const [ proposed, proposedNow ] = [
			this.shown.map( ( { key, markers } ) => markers.length && key ),
			this.after.map(
				( { markers }, i ) => markers.length && this.shownKeys[ i ]
			),
		].map( ( list ) => new Set< unknown >( list ) );
		const listsOf = ( content: string ) =>
			( content.match( /<!-- wp:list (?:\{.*?\} )?-->/g ) ?? [] ).map(
				( list ) =>
					String( list.match( /"(?:start|type|reversed)":[^,}]*/g ) )
			);
		const lists = listsOf( this.input.content );
		const objectsOf = ( content: string ): string[] =>
			content.match(
				/<img\s[^>]*>|<small class="docx-placeholder[^]*?<\/small>/g
			) ?? [];
		const objects = objectsOf( this.input.content );
		const fewer = ( pattern: RegExp ) =>
			Math.max(
				0,
				( imported.content.match( pattern )?.length ?? 0 ) -
					( this.input.content.match( pattern )?.length ?? 0 )
			);
		const hrefs = ( content: string ) => [
			...new Set( content.match( /\bhref="[^"]*"/g ) ),
		];
		const shown = new Set(
			this.after.flatMap( ( leaf ) => [ ...notesIn( leaf ) ] )
		);
		const missing = census( {
			before: index,
			after: this.files.read( bytes ).index,
			decided: this.decidedNodes,
			isHidden: ( node ) => {
				const id = changes.get( node );
				return (
					! id || ! doc.changes[ id ] || ! this.noteOfChange.has( id )
				);
			},
			isShown: ( node ) =>
				shown.has(
					Number(
						this.noteOfChange.get( changes.get( node ) ?? '' ) ??
							NaN
					)
				),
			isTold: ( change ) => this.told.has( nameOf( change ) ),
			formats: this.goneFormats,
			opened: this.openedChunks,
			isReshaped: ( node ) => {
				const key = keys.get( node );
				const before = was.get( key );
				const now = is.get( key );
				return (
					!! before &&
					! (
						now && [ ...before ].some( ( look ) => now.has( look ) )
					)
				);
			},
			isSettled: ( node ) => {
				const key = blockOf( node );
				return proposed.has( key ) && ! proposedNow.has( key );
			},
			isUnedited: ( node ) => {
				const key = blockOf( node );
				return (
					!! key &&
					( signed.get( key ) === signedNow.get( key ) ||
						isIn( node, left.same ) )
				);
			},
			isRemoved: ( node ) => {
				const key = blockOf( node );
				return (
					( !! key && ! present.has( key ) ) ||
					isIn( node, left.gone )
				);
			},
			isShaped: ( row ) => left.shaped.has( row ),
			comments: this.uneditedComments( shown ),
			hasSameLists: listsOf( imported.content ).every( ( list ) => {
				const at = lists.indexOf( list );
				lists.splice( at, 1 );
				return at >= 0;
			} ),
			hasSameObjects: objectsOf( imported.content ).every( ( item ) => {
				const at = objects.indexOf( item );
				objects.splice( at, 1 );
				return at >= 0;
			} ),
			removed: {
				links:
					hrefs( imported.content ).filter(
						( href ) =>
							! hrefs( this.input.content ).includes( href )
					).length || fewer( /<a\s/g ),
				images: fewer( /<img\s/g ),
				tables: fewer( /<!-- wp:table[\s-]/g ),
				spans: fewer( /\s(?:col|row)span=/g ),
				labels: fewer( /docx-placeholder/g ),
			},
		} );
		return censusNotice( missing, [ ...this.losses.values() ] );
	}

	/**
	 * Comments that the post still has as they were imported.
	 * @param shown Notes that blocks still have.
	 */
	private uneditedComments( shown: Set< number > ): Set< string > {
		const { imported } = this.opened;
		const now = pairNotes( imported.notes, this.input.notes );
		const wasShown = new Set(
			this.shown.flatMap( ( leaf ) => [ ...notesIn( leaf ) ] )
		);
		return new Set(
			imported.notes.flatMap( ( note ) => {
				const own = now.get( note.id );
				const id = note.word.commentId;
				const thread = note.parent ?? note.id;
				return id !== undefined &&
					// A thread goes with the text it is about.
					( ! wasShown.has( thread ) || shown.has( thread ) ) &&
					own?.text === note.text &&
					!! own.resolved === !! note.resolved
					? id
					: [];
			} )
		);
	}

	/**
	 * Reads the file back and says what it does not show as the post does.
	 * @param bytes
	 */
	private verify( bytes: Uint8Array ) {
		const { doc, index, imported: written } = this.files.read( bytes );
		this.reportHidden( doc, written, index );
		this.reportFollowed();
		this.reportDropped( doc, index );
		this.reportMoves( doc );
		this.reportRewritten();
		this.reportSettings( written );
		this.reportLinks();
		this.reportLabels( written );
		this.reportExternal( doc, index.package );
		const compare = ( bold?: Set< number > ) =>
			compareExport(
				this.after,
				this.input.footnotes,
				written,
				this.unseenFormats( doc, written ),
				bold
			);
		let result = compare();
		if ( result.length ) {
			const bold = boldHeadings( index );
			result = bold.size ? compare( bold ) : result;
		}
		[ this.difference ] = result;
		for ( const { code, message, count } of result ) {
			this.lose( code, message, count );
		}
	}
}

const textOfLeaf = ( { tokens }: Leaf ) =>
	tokens.map( ( { text } ) => text ).join( '' );

const sameMarkers = ( ...leaves: [ Leaf, Leaf ] ) => {
	const [ a, b ] = leaves.map( ( { markers } ) =>
		JSON.stringify( markers.map( ( { type, after } ) => [ type, after ] ) )
	);
	return a === b;
};

function sameLeaves( a: Leaf[], b: Leaf[] ): boolean {
	return (
		a.length === b.length &&
		a.every( ( { signature }, i ) => signature === b[ i ].signature )
	);
}

/**
 * Without changes that held nothing but a field that is gone.
 * @param xml
 * @param source
 */
const withoutShells = ( xml: string, source: string ) =>
	xml.replace(
		// In properties an empty change is a paragraph mark, a row or a number.
		/<((?:[\w.-]+:)?(?:rPr|trPr|numPr))\b[^<>]*(?<!\/)>[^]*?<\/\1>|<((?:[\w.-]+:)?(?:ins|del|moveFrom|moveTo))\s[^<>]*(?:\/>|><\/\2>)/g,
		( found, properties ) => {
			if ( properties ) {
				return found;
			}
			const start = found.replace( /\/?>[^]*$/, '' );
			return [ '/>', '></' ].some( ( end ) =>
				source.includes( start + end )
			)
				? found
				: '';
		}
	);

/**
 * Changes to the formatting of paragraph marks. The reader leaves them out.
 * @param index
 * @param index.parts
 * @param index.documentPart
 */
const markFormatsOf = ( { parts, documentPart }: SourceIndex ): Change[] => {
	const { root, source } = parts[ documentPart ];
	return source.includes( 'rPrChange' )
		? [ ...descendants( root, 'w:rPrChange' ) ]
				.filter( ( { parent } ) => parent?.parent?.tag === 'w:pPr' )
				.map( ( node ) => ( {
					id: '',
					wordIds: [],
					kind: 'mark-format' as Change[ 'kind' ],
					author: attr( node, 'w:author' ) ?? '',
					date: attr( node, 'w:date' ),
				} ) )
		: [];
};

const labelOf = ( { tokens }: Leaf ) =>
	tokens
		.filter( ( { marks } ) =>
			marks.some( ( mark ) => hasClass( mark, PLACEHOLDER ) )
		)
		.map( ( { text } ) => text )
		.join( '' );

/**
 * Whether a paragraph has nothing but labels, and a block has them now.
 * @param leaf
 * @param segment
 * @param segment.leaves
 * @param segment.leaves.0
 */
function hasLabelsOf( leaf: Leaf, { leaves: [ own ] }: Segment ): boolean {
	const label = labelOf( own );
	return (
		!! label &&
		own.tokens.length === [ ...label ].length &&
		labelOf( leaf ).includes( label )
	);
}

const sameWords = ( a: Leaf, b: Leaf ) =>
	a.tokens.length === b.tokens.length &&
	a.tokens.every( ( token, i ) => keyOf( token ) === keyOf( b.tokens[ i ] ) );

/**
 * How much of a text is from another one.
 * @param text
 * @param from
 */
function shareOf( text: Token[], from: Token[] ): number {
	const found = text.length && from.length;
	return found
		? diffWords( from.map( keyOf ), text.map( keyOf ) ).length / text.length
		: 0;
}

/**
 * What tells a change from others, also after some of them were decided.
 * @param change
 * @param change.tag
 * @param change.attributes
 */
const nameOf = ( { tag, attributes }: XmlElement ) =>
	[
		tag,
		...attributes.map( ( { name, value } ) => `${ name }=${ value }` ),
	].join( ' ' );

/**
 * Share of the characters two blocks have in common.
 * @param a
 * @param b
 */
function likeness( a: Leaf, b: Leaf ): number {
	const [ x, y ] = [ a, b ].map( ( { tokens } ) => tokens.map( keyOf ) );
	const size = Math.max( x.length, y.length );
	return size ? diffWords( x, y ).length / size : 0;
}

function proposalOf( leaf: Leaf ): { after: Sections; id: string } | undefined {
	const marker = leaf.markers.find(
		( { type, after }: Marker ) =>
			type === 'pending-attributes' && ( after?.body || after?.head )
	);
	return marker
		? {
				after: { ...sourcedAttributes( leaf.block ), ...marker.after },
				id: String( marker.commentId ),
			}
		: undefined;
}

// Word needs a paragraph next to a table, and the post does not show it.
const withoutBlanks = ( html: string ) =>
	html.replace( /(?:<br\s*\/?>\s*)+/g, '<br>' ).replace( /^<br>|<br>$/g, '' );

function sameText( a: string, b: string ): boolean {
	const flat = ( html: string ) =>
		JSON.stringify(
			tokensOf( html ).map( ( { text, marks, object } ) => [
				text === '\u00a0' ? ' ' : text,
				formatOf( marks ),
				object?.tag,
			] )
		);
	return a === b || flat( a ) === flat( b );
}
