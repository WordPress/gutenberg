/**
 * What the editor makes of accepting and rejecting suggestions, on
 * serialized content. It follows `use-suggestion-decisions.ts` and
 * `resolution.ts` of the editor package: a payload is applied as written, and
 * a suggestion whose block is gone does nothing.
 */
import {
	getContent,
	isTextBlock,
	noteIdsOf,
	parseBlocks,
	serializeBlocks,
	sourcedAttributes,
	walkBlocks,
	withAttributes,
	withContent,
	withInnerBlocks,
} from './blocks.ts';
import type { Block, TableRowAttributes } from './blocks.ts';
import {
	attributeOf,
	EMPTY_CELL,
	formatElements,
	hasClass,
	markKey,
	parseRichText,
	PLACEHOLDER,
	serializeRichText,
	suggestionOf,
	TAB,
} from './html.ts';
import type { FormatDescriptor, Mark, Run } from './html.ts';
import type {
	NoteSpec,
	Outline,
	OutlineNode,
	TextFormat,
	WordPressImport,
} from './types.ts';

export type Decision = 'accept' | 'reject';

interface Marker {
	type: string;
	commentId: number;
	groupId?: string;
	after?: Record< string, unknown >;
	nested?: Marker[];
}

interface DeltaRun {
	offset: number;
	length: number;
	added: FormatDescriptor[];
	removed: FormatDescriptor[];
}

// Decides every suggestion of an import.
export function resolveAll(
	imported: WordPressImport,
	decision: Decision
): string {
	return resolve(
		imported,
		Object.fromEntries(
			imported.notes
				.filter( ( { kind } ) => kind === 'suggestion' )
				.map( ( { id } ) => [ id, decision ] )
		)
	).content;
}

/**
 * Decides some suggestions. The ones grouped with a decided suggestion, and
 * its copies in other versions of a paragraph, are decided with it.
 *
 * @param imported  Content with its notes.
 * @param decisions Decision by note id.
 * @return The import with those suggestions decided, and their notes gone.
 */
export function resolve(
	imported: WordPressImport,
	decisions: Record< number, Decision >
): WordPressImport {
	const notes = new Map(
		imported.notes.map( ( note ) => [ note.id, note ] )
	);
	const decided = new Set< number >();
	const post = new Post( parseBlocks( imported.content ) );
	// As in the editor, a token only counts between notes of one author.
	const copies = new Map< string, number[] >();
	const copyKey = ( { author, payload }: NoteSpec ) =>
		payload?.copyOf && `${ payload.copyOf } ${ author }`;
	for ( const note of imported.notes ) {
		const key = copyKey( note );
		if ( key ) {
			addTo( copies, key, note.id );
		}
	}
	// Deciding all goes from the newest when it rejects, as in `decideAll()`.
	const queue = Object.entries( decisions )
		.map( ( [ id, decision ] ) => ( { id: Number( id ), decision } ) )
		.sort( ( a, b ) =>
			a.decision === 'reject' && b.decision === 'reject'
				? b.id - a.id
				: Number( a.decision === 'reject' ) -
						Number( b.decision === 'reject' ) || a.id - b.id
		);
	for ( const { id, decision } of queue ) {
		const note = notes.get( id );
		if ( ! note?.payload || decided.has( id ) ) {
			continue;
		}
		// A copy brings the rest of its group along, as in the editor.
		const members = [ id, ...post.partnersOf( note, notes ) ].flatMap(
			( member ) => [
				member,
				...(
					copies.get( copyKey( notes.get( member )! ) ?? '' ) ?? []
				).flatMap( ( copy ) => [
					copy,
					...post.partnersOf( notes.get( copy )!, notes ),
				] ),
			]
		);
		for ( const member of members ) {
			if ( ! decided.has( member ) ) {
				decided.add( member );
				post.decide( notes.get( member )!, decision );
			}
		}
	}
	// The editor keeps only the footnotes the content has an anchor for.
	const blocks = post.blocks();
	const anchors = anchorsIn( blocks );
	const isUnused = ( block: Block ) =>
		block.name === 'core/footnotes' && ! anchors.length;
	const places = new Map( anchors.map( ( id, index ) => [ id, index + 1 ] ) );
	return {
		...imported,
		content: serializeBlocks(
			renumberAnchors(
				blocks.filter( ( block ) => ! isUnused( block ) ),
				places
			)
		),
		notes: withoutCopies(
			imported.notes.filter( ( { id } ) => ! decided.has( id ) ),
			blocks
		),
		footnotes: imported.footnotes
			.filter( ( { id } ) => places.has( id ) )
			.sort( ( a, b ) => places.get( a.id )! - places.get( b.id )! ),
	};
}

/*
 * A change shown in two versions of a paragraph has a note for each. The note
 * of the version that went is done when the other one is still there.
 */
function withoutCopies( notes: NoteSpec[], blocks: Block[] ): NoteSpec[] {
	const live = new Set< number >();
	walkBlocks( blocks, ( block ) => {
		markersOf( block ).forEach( ( { commentId } ) =>
			live.add( commentId )
		);
		for ( const part of block.innerContent ) {
			for ( const [ , id ] of part?.matchAll(
				/data-suggestion-id="(\d+)"/g
			) ?? [] ) {
				live.add( Number( id ) );
			}
		}
	} );
	const open = new Set(
		notes
			.filter( ( { id } ) => live.has( id ) )
			.flatMap( ( { word } ) => word.changeIds ?? [] )
	);
	return notes.filter(
		( { id, kind, word } ) =>
			kind === 'comment' ||
			live.has( id ) ||
			! word.changeIds?.every( ( change ) => open.has( change ) )
	);
}

function groupOf( note: NoteSpec | undefined ): unknown {
	return note?.payload?.operations.find( ( { groupId } ) => groupId )
		?.groupId;
}

/** A block of the post while suggestions are decided. */
interface Node {
	block: Block;
	parent: Node | null;
	/** Its inner blocks, the ones that are gone too. */
	children: Node[];
	isGone: boolean;
	/** Whether some of its inner blocks are gone. */
	hasGone: boolean;
	/** Its rich text or table cells, once a suggestion in them is decided. */
	text?: Text;
	table?: Table;
}

/*
 * The blocks of a post, found by the notes and groups they hold: a decision
 * looks only at the block and the text it changes. The blocks are written out
 * once, at the end.
 */
class Post {
	private top: Node[];
	private byNote = new Map< number, Node[] >();
	private byGroup = new Map< string, Node[] >();
	/** Whether a block at the top level was decided. */
	private isTopDecided = false;

	constructor( blocks: Block[] ) {
		this.top = blocks.map( ( block ) => this.read( block, null ) );
	}

	private read( block: Block, parent: Node | null ): Node {
		const node: Node = {
			block,
			parent,
			children: [],
			isGone: false,
			hasGone: false,
		};
		if ( block.name ) {
			new Set( noteIdsOf( block ) ).forEach( ( id ) =>
				addTo( this.byNote, id, node )
			);
			new Set(
				markersOf( block ).map( ( { groupId } ) => groupId )
			).forEach(
				( group ) => group && addTo( this.byGroup, group, node )
			);
		}
		node.children = block.innerBlocks.map( ( inner ) =>
			this.read( inner, node )
		);
		return node;
	}

	partnersOf( note: NoteSpec, notes: Map< number, NoteSpec > ): number[] {
		const group = groupOf( note ) as string | undefined;
		const partners = new Set< number >();
		for ( const { block, isGone } of this.byGroup.get( group! ) ?? [] ) {
			// Only the outer marker says which group a block is in.
			if (
				isGone ||
				block.attrs.metadata?.suggestion?.groupId !== group
			) {
				continue;
			}
			for ( const id of noteIdsOf( block ) ) {
				if ( groupOf( notes.get( id ) ) === group ) {
					partners.add( id );
				}
			}
		}
		return [ ...partners ];
	}

	// Applies one decision to the first block that has the note.
	decide( note: NoteSpec, decision: Decision ) {
		const node = this.byNote
			.get( note.id )
			?.find( ( { isGone } ) => ! isGone );
		if ( ! node ) {
			return;
		}
		this.isTopDecided ||= ! node.parent;
		if ( ! decideNode( node, note, decision ) ) {
			if ( node.parent ) {
				node.parent.hasGone = true;
			}
			remove( node );
		}
	}

	blocks(): Block[] {
		const blocks = this.top
			.filter( ( { isGone } ) => ! isGone )
			.map( written );
		return this.isTopDecided ? tidy( blocks ) : blocks;
	}
}

function addTo< Key, Value >(
	map: Map< Key, Value[] >,
	key: Key,
	value: Value
) {
	const list = map.get( key );
	if ( list ) {
		list.push( value );
	} else {
		map.set( key, [ value ] );
	}
}

function remove( node: Node ) {
	// What is below a block that is gone is gone already.
	if ( ! node.isGone ) {
		node.isGone = true;
		node.children.forEach( remove );
	}
}

// The block with everything decided in it.
function written( node: Node ): Block {
	const block = withDecidedText( node );
	const inner = node.children
		.filter( ( { isGone } ) => ! isGone )
		.map( written );
	return node.hasGone
		? withInnerBlocks( block, inner )
		: { ...block, innerBlocks: inner };
}

function withDecidedText( { block, text, table }: Node ): Block {
	if ( text ) {
		return withContent( block, text.html() );
	}
	return table ? withAttributes( block, table.sections() ) : block;
}

function markersOf( block: Block ): Marker[] {
	const outer: Marker | undefined = block.attrs.metadata?.suggestion;
	return outer ? [ outer, ...( outer.nested ?? [] ) ] : [];
}

// One blank line between blocks, whatever was taken out.
function tidy( blocks: Block[] ): Block[] {
	return blocks.filter(
		( { name, innerContent } ) =>
			name || innerContent.join( '' ).trim() !== ''
	);
}

/*
 * Decides a suggestion on a block, and says whether the block stays. It stays
 * linked to the note, which the editor keeps as the record of the decision.
 */
function decideNode( node: Node, note: NoteSpec, decision: Decision ): boolean {
	const [ lead ] = note.payload!.operations;
	if ( lead.type === 'inline-suggestion' ) {
		if ( node.block.name === 'core/table' ) {
			node.table ??= new Table( node.block );
			return node.table.decide( note, decision );
		}
		if ( isTextBlock( node.block ) ) {
			node.text ??= new Text( getContent( node.block ) );
			node.text.decide( note, decision );
		}
		return true;
	}
	if (
		! markersOf( node.block ).some(
			( { commentId } ) => commentId === note.id
		)
	) {
		return true;
	}
	const isInsertion = lead.type === 'block-insert-after';
	const isRemoval = lead.type === 'block-remove';
	if (
		( isInsertion && decision === 'reject' ) ||
		( isRemoval && decision === 'accept' )
	) {
		return false;
	}
	node.block = withoutMarker( node.block, note.id );
	if ( decision === 'accept' && lead.type === 'attribute-set' ) {
		// The new values can replace the text or cells.
		node.block = withAttributes(
			withDecidedText( node ),
			Object.fromEntries(
				note.payload!.operations.map( ( { attribute, after } ) => [
					attribute,
					after,
				] )
			)
		);
		delete node.text;
		delete node.table;
	}
	return true;
}

function withMetadata( block: Block, changes: Record< string, any > ): Block {
	const metadata = { ...block.attrs.metadata };
	for ( const [ key, value ] of Object.entries( changes ) ) {
		if ( value === undefined ) {
			delete metadata[ key ];
		} else {
			metadata[ key ] = value;
		}
	}
	const attrs = { ...block.attrs, metadata };
	if ( ! Object.keys( metadata ).length ) {
		delete ( attrs as Record< string, unknown > ).metadata;
	}
	return { ...block, attrs };
}

// Takes one marker off a block; what was nested in it moves out.
function withoutMarker( block: Block, id: number ): Block {
	const left = markersOf( block ).filter(
		( { commentId } ) => commentId !== id
	);
	if ( ! left.length ) {
		return withMetadata( block, { suggestion: undefined } );
	}
	const [ { nested: _, ...outer }, ...rest ] = left;
	return withMetadata( block, {
		suggestion: rest.length ? { ...outer, nested: rest } : outer,
	} );
}

// White space alone does not keep a row or cell; an image does.
const isBlank = ( { object, text }: Run ) => ! object && ! text.trim();

const isHeldCell = ( { text, marks }: Run ) =>
	text.startsWith( EMPTY_CELL ) &&
	marks.some( ( mark ) => suggestionOf( mark )?.scope );

/*
 * Whether a list item only holds the list below it, at a level the document
 * skips, and shows nothing: it is empty, and alone in a list with no markers.
 * One that somebody typed in, or added an item next to, is a real item.
 */
export function isSpacer( block: Block, parent?: Block ): boolean {
	return (
		block.name === 'core/list-item' &&
		block.attrs.metadata?.docx?.spacer === true &&
		getContent( block ) === '' &&
		parent?.name === 'core/list' &&
		parent.innerBlocks.length === 1 &&
		parent.attrs.ordered === true &&
		parent.attrs.type === 'none'
	);
}

/** Rich text while suggestions in it are decided. */
class Text {
	/** Each run of the text, and what decisions made of it. */
	private slots: Run[][];
	private byNote = new Map< number, number[] >();
	/** Runs that are more than white space. */
	private solid = 0;
	/** Every slot before this one is empty. */
	private start = 0;

	constructor( html: string ) {
		this.slots = parseRichText( html ).map( ( run ) => [ run ] );
		this.slots.forEach( ( [ run ], at ) => {
			this.solid += Number( ! isBlank( run ) );
			new Set(
				run.marks.map( ( mark ) => suggestionOf( mark )?.id )
			).forEach(
				( id ) => id !== undefined && addTo( this.byNote, id, at )
			);
		} );
	}

	noteIds(): Iterable< number > {
		return this.byNote.keys();
	}

	isBlank(): boolean {
		return this.solid === 0;
	}

	html(): string {
		return serializeRichText( this.slots.flat() );
	}

	private put( at: number, runs: Run[] ) {
		const solidIn = ( list: Run[] ) =>
			list.filter( ( run ) => ! isBlank( run ) ).length;
		this.solid += solidIn( runs ) - solidIn( this.slots[ at ] );
		this.slots[ at ] = runs;
	}

	private first(): Run | undefined {
		while ( this.slots[ this.start ]?.length === 0 ) {
			this.start++;
		}
		return this.slots[ this.start ]?.[ 0 ];
	}

	// Decides what a note marks. Says whether it still marked anything.
	decide( note: NoteSpec, decision: Decision ): boolean {
		const delta = note.payload!.operations[ 0 ].delta as
			DeltaRun[] | undefined;
		let offset = 0;
		let isMarked = false;
		for ( const at of this.byNote.get( note.id ) ?? [] ) {
			const runs = this.slots[ at ];
			if ( ! runs.length ) {
				continue;
			}
			isMarked = true;
			this.put(
				at,
				runs.flatMap( ( run ) => {
					const from = offset;
					offset += run.text.length;
					return decideRun( run, from, delta, note.id, decision );
				} )
			);
		}
		return isMarked;
	}

	// The scope of what a decision takes out of the text, if it has one.
	removedScope( id: number, decision: Decision ) {
		const removed = decision === 'accept' ? 'del' : 'add';
		for ( const at of this.byNote.get( id ) ?? [] ) {
			for ( const { marks } of this.slots[ at ] ) {
				for ( const mark of marks ) {
					const own = suggestionOf( mark );
					if ( own?.id === id && own.kind === removed && own.scope ) {
						return own.scope;
					}
				}
			}
		}
		return undefined;
	}

	isHeld(): boolean {
		const first = this.first();
		return !! first && isHeldCell( first );
	}

	// The stand-in for text goes with the last mark that needs it.
	dropStandIn() {
		const first = this.first();
		if ( first?.text.startsWith( EMPTY_CELL ) && ! isHeldCell( first ) ) {
			const [ , ...rest ] = this.slots[ this.start ];
			const text = first.text.slice( 1 );
			this.put( this.start, [
				...( text ? [ { ...first, text } ] : [] ),
				...rest,
			] );
		}
	}
}

interface Cell {
	attributes: TableRowAttributes[ 'cells' ][ number ];
	text: Text;
	isChanged: boolean;
	isGone: boolean;
}

interface Row {
	attributes: TableRowAttributes;
	section: 'head' | 'body' | 'foot';
	cells: Cell[];
	isGone: boolean;
}

/*
 * A table while suggestions in it are decided. A row or cell goes with its
 * suggestion's text when nothing else is left in it. A table is never left
 * without body rows: the other rows move there, and a table with no rows at
 * all goes.
 */
class Table {
	private rows: Row[] = [];
	private byNote = new Map< number, Map< Row, Cell[] > >();
	private bodyRows = 0;
	/** Rows without cells, which go with the first decision. */
	private empty: Row[] = [];

	constructor( block: Block ) {
		const { head = [], body = [], foot = [] } = sourcedAttributes( block );
		for ( const [ section, rows ] of Object.entries( {
			head,
			body,
			foot,
		} ) ) {
			for ( const attributes of rows ) {
				this.read( section as Row[ 'section' ], attributes );
			}
		}
	}

	private read( section: Row[ 'section' ], attributes: TableRowAttributes ) {
		const row: Row = {
			attributes,
			section,
			cells: attributes.cells.map( ( cell ) => ( {
				attributes: cell,
				text: new Text( cell.content ),
				isChanged: false,
				isGone: false,
			} ) ),
			isGone: false,
		};
		this.rows.push( row );
		this.bodyRows += Number( section === 'body' );
		if ( ! row.cells.length ) {
			this.empty.push( row );
		}
		for ( const cell of row.cells ) {
			for ( const id of cell.text.noteIds() ) {
				const rows = this.byNote.get( id ) ?? new Map();
				this.byNote.set( id, rows );
				addTo( rows, row, cell );
			}
		}
	}

	private drop( row: Row ) {
		row.isGone = true;
		this.bodyRows -= Number( row.section === 'body' );
	}

	// Decides a suggestion, and says whether the table stays.
	decide( note: NoteSpec, decision: Decision ): boolean {
		let hasRemoved = this.empty.length > 0;
		this.empty.forEach( ( row ) => this.drop( row ) );
		this.empty = [];
		for ( const [ row, cells ] of this.byNote.get( note.id ) ?? [] ) {
			if ( row.isGone ) {
				continue;
			}
			let isRowMarked = false;
			for ( const cell of cells ) {
				const { text } = cell;
				const scope = text.removedScope( note.id, decision );
				const wasHeld = text.isHeld();
				if ( cell.isGone || ! text.decide( note, decision ) ) {
					continue;
				}
				cell.isChanged = true;
				if ( wasHeld ) {
					text.dropStandIn();
				}
				isRowMarked ||= scope === 'row';
				cell.isGone = scope === 'cell' && text.isBlank();
			}
			const left = row.cells.filter( ( { isGone } ) => ! isGone );
			if (
				! left.length ||
				( isRowMarked && left.every( ( { text } ) => text.isBlank() ) )
			) {
				this.drop( row );
				hasRemoved = true;
			}
		}
		if ( ! hasRemoved || this.bodyRows ) {
			return true;
		}
		// Head rows come before foot rows here.
		const left = this.rows.filter( ( { isGone } ) => ! isGone );
		for ( const row of left ) {
			row.section = 'body';
			for ( const cell of row.cells ) {
				cell.attributes = { ...cell.attributes, tag: 'td' };
			}
		}
		this.rows = left;
		this.bodyRows = left.length;
		return left.length > 0;
	}

	sections(): Record< Row[ 'section' ], TableRowAttributes[] > {
		const rowsOf = ( section: Row[ 'section' ] ) =>
			this.rows
				.filter( ( row ) => row.section === section && ! row.isGone )
				.map( ( { attributes, cells } ) => ( {
					...attributes,
					cells: cells
						.filter( ( { isGone } ) => ! isGone )
						.map( ( cell ) =>
							cell.isChanged
								? {
										...cell.attributes,
										content: cell.text.html(),
									}
								: cell.attributes
						),
				} ) );
		return {
			head: rowsOf( 'head' ),
			body: rowsOf( 'body' ),
			foot: rowsOf( 'foot' ),
		};
	}
}

// A run that starts at an offset in the marked text, after a decision.
function decideRun(
	run: Run,
	offset: number,
	delta: DeltaRun[] | undefined,
	id: number,
	decision: Decision
): Run[] {
	const kinds = run.marks
		.map( suggestionOf )
		.filter( ( suggestion ) => suggestion?.id === id )
		.map( ( suggestion ) => suggestion!.kind );
	if ( ! kinds.length ) {
		return [ run ];
	}
	if ( kinds.includes( decision === 'accept' ? 'del' : 'add' ) ) {
		return [];
	}
	const marks = run.marks.filter(
		( mark ) => suggestionOf( mark )?.id !== id
	);
	if ( ! kinds.includes( 'format' ) ) {
		return [ { ...run, marks } ];
	}
	// Each stretch gets its old formatting back, or the new one for good.
	const end = offset + run.text.length;
	return ( delta ?? [] ).flatMap( ( entry ) => {
		const from = Math.max( entry.offset, offset );
		const to = Math.min( entry.offset + entry.length, end );
		return from < to
			? [
					{
						...run,
						text: run.text.slice( from - offset, to - offset ),
						marks: applyFormat(
							marks,
							decision === 'accept'
								? entry
								: { added: entry.removed, removed: entry.added }
						),
					},
				]
			: [];
	} );
}

const FORMAT_KEYS: Record< string, keyof TextFormat > = {
	'core/bold': 'bold',
	'core/italic': 'italic',
	'core/underline': 'underline',
	'core/strikethrough': 'strike',
	'core/superscript': 'superscript',
	'core/subscript': 'subscript',
	'core/code': 'code',
};

function elementOf( { type, attributes = {} }: FormatDescriptor ): Mark | null {
	if ( type === 'core/link' ) {
		return { tag: 'a', attrs: [ [ 'href', attributes.url ] ] };
	}
	if ( type === 'core/text-color' ) {
		return {
			tag: 'mark',
			attrs: [
				[ 'style', attributes.style ],
				[ 'class', 'has-inline-color' ],
			],
		};
	}
	const key = FORMAT_KEYS[ type ];
	return key ? formatElements( { [ key ]: true } )[ 0 ].mark : null;
}

function applyFormat(
	marks: Mark[],
	{ added, removed }: Pick< DeltaRun, 'added' | 'removed' >
): Mark[] {
	const elements = ( descriptors: FormatDescriptor[] ) =>
		descriptors.map( elementOf ).filter( ( mark ) => mark !== null );
	const gone = new Set( elements( removed ).map( markKey ) );
	const kept = marks.filter( ( mark ) => ! gone.has( markKey( mark ) ) );
	const present = new Set( kept.map( markKey ) );
	return [
		...kept,
		...elements( added ).filter(
			( mark ) => ! present.has( markKey( mark ) )
		),
	];
}

// Ids of the footnotes in content, in reading order.
function anchorsIn( blocks: Block[] ): string[] {
	const ids = new Set< string >();
	const read = ( html: string ) => {
		for ( const { object } of parseRichText( html ) ) {
			const id = object && attributeOf( object, 'data-fn' );
			if ( id ) {
				ids.add( id );
			}
		}
	};
	walkBlocks( blocks, ( block ) =>
		block.innerContent.forEach( ( part ) => part && read( part ) )
	);
	return [ ...ids ];
}

// Writes each anchor's place in the list as its number.
function renumberAnchors(
	blocks: Block[],
	places: Map< string, number >
): Block[] {
	return blocks.map( ( block ) => ( {
		...block,
		innerBlocks: renumberAnchors( block.innerBlocks, places ),
		innerContent: block.innerContent.map(
			( part ) =>
				part &&
				part.replace(
					/(<a href="#([^"]+)" id="\2-link">)[^<]*(?=<\/a>)/g,
					( whole, link, id ) =>
						places.has( id )
							? `${ link }${ places.get( id ) }`
							: whole
				)
		),
	} ) );
}

// The document's text in rich text: no objects, no stand-in labels.
function textOf( html: string ): string {
	return parseRichText( html )
		.filter(
			( { marks, object } ) =>
				! object &&
				! marks.some( ( mark ) => hasClass( mark, PLACEHOLDER ) )
		)
		.map( ( { text } ) => text )
		.join( '' )
		.replaceAll( TAB, '\t' )
		.replaceAll( '\u00A0', ' ' );
}

// The text and structure of post content, to compare with other apps.
export function outlineOfContent(
	content: string,
	footnotes: WordPressImport[ 'footnotes' ] = []
): Outline {
	const nodes: OutlineNode[] = [];
	const blocks = parseBlocks( content );
	const visit = ( inner: Block[], depth: number, parent?: Block ) => {
		for ( const block of inner ) {
			switch ( block.name ) {
				case null:
					// Loose HTML is no block; it still is text.
					if ( block.innerContent.join( '' ).trim() ) {
						nodes.push( {
							type: 'paragraph',
							kind: 'p',
							text: textOf( block.innerContent.join( '' ) ),
						} );
					}
					break;
				case 'core/list':
					visit( block.innerBlocks, depth + 1, block );
					break;
				case 'core/list-item':
					if ( isSpacer( block, parent ) ) {
						visit( block.innerBlocks, depth, block );
						break;
					}
					nodes.push( {
						type: 'paragraph',
						kind: 'li',
						level: Math.max( depth, 0 ),
						text: textOf( getContent( block ) ),
					} );
					visit( block.innerBlocks, depth );
					break;
				case 'core/heading':
					nodes.push( {
						type: 'paragraph',
						kind: `h${ ( block.attrs.level ?? 2 ) as 1 }`,
						text: textOf( getContent( block ) ),
					} );
					break;
				case 'core/table': {
					const {
						head = [],
						body = [],
						foot = [],
					} = sourcedAttributes( block );
					const rows = [ ...head, ...body, ...foot ].map(
						( { cells } ) =>
							cells.map( ( cell ) => ( {
								text: textOf( cell.content ),
								colSpan: Number( cell.colspan ?? 1 ),
								rowSpan: Number( cell.rowspan ?? 1 ),
							} ) )
					);
					if ( rows.length ) {
						nodes.push( { type: 'table', rows } );
					}
					break;
				}
				case 'core/image':
				case 'core/nextpage':
				case 'core/separator':
					nodes.push( { type: 'paragraph', kind: 'p', text: '' } );
					break;
				case 'core/footnotes':
					break;
				case 'core/paragraph':
					nodes.push( {
						type: 'paragraph',
						kind: 'p',
						text: textOf( getContent( block ) ),
					} );
					break;
				default:
					visit( block.innerBlocks, depth );
			}
		}
	};
	visit( blocks, -1 );
	return {
		nodes,
		footnotes: anchorsIn( blocks ).flatMap( ( id ) =>
			footnotes
				.filter( ( footnote ) => footnote.id === id )
				.map( ( footnote ) => textOf( footnote.content ).trim() )
		),
	};
}
