/**
 * The neutral model shared by the reader, the WordPress mapper and the writer.
 * See docs/contract.md.
 */

export type ChangeKind =
	| 'insert'
	| 'delete'
	| 'move-from'
	| 'move-to'
	| 'format'
	| 'paragraph-format'
	| 'paragraph-insert'
	| 'paragraph-delete'
	| 'row-insert'
	| 'row-delete'
	| 'cell-insert'
	| 'cell-delete'
	| 'cell-merge'
	| 'table-format'
	| 'section-format'
	| 'numbering';

/** One tracked change. Revisions that belong together share one Change. */
export interface Change {
	/** Unique in the document, stable for the same file: `r1`, `r2`, … */
	id: string;
	kind: ChangeKind;
	/** Exactly as in the file; '' when the file has none. */
	author: string;
	initials?: string;
	/** Exactly as in the file (`w:date`), not normalised. */
	date?: string;
	/** Every `w:id` folded into this change. */
	wordIds: string[];
	/** Name of the move for move-from / move-to pairs. */
	moveName?: string;
}

export interface TextFormat {
	bold?: boolean;
	italic?: boolean;
	underline?: boolean;
	strike?: boolean;
	superscript?: boolean;
	subscript?: boolean;
	code?: boolean;
	/** Hex without `#`, when it differs from the paragraph's default. */
	color?: string;
	highlight?: string;
	/** Hyperlink target. */
	href?: string;
}

export interface InlineBase {
	/** Ids of the insert, delete or move changes on this run, outermost first. */
	changes: string[];
	/** Effective formatting now (with a pending format change applied). */
	format: TextFormat;
	/** The pending format change and the formatting it replaces. */
	formatChange?: { change: string; before: TextFormat };
	/** Ids of comments whose range covers this run. */
	comments: string[];
}

export type Inline = InlineBase &
	(
		| { type: 'text'; text: string }
		| { type: 'break'; kind: 'line' | 'page' | 'column' }
		| { type: 'tab' }
		| { type: 'image'; image: ImageRef }
		| { type: 'footnote'; noteId: string; noteType: 'footnote' | 'endnote' }
		/** Something WordPress cannot show; `label` is its plain-text stand-in. */
		| { type: 'opaque'; label: string; element: string }
	);

export interface ImageRef {
	/** Part name in the package, e.g. `word/media/image1.png`. */
	part?: string;
	externalUrl?: string;
	alt?: string;
	widthPx?: number;
	heightPx?: number;
	contentType?: string;
}

export interface ParagraphFormat {
	/** 1–6 for headings (Title is 1). */
	heading?: number;
	align?: 'left' | 'center' | 'right' | 'justify';
	list?: { ordered: boolean; level: number; numId: string; start?: number };
	/**
	 * The list that numbers a paragraph that is no list item here: a heading, or
	 * a paragraph whose numbered part has a hidden mark. Lists go on from it.
	 */
	hiddenList?: ParagraphFormat[ 'list' ];
	quote?: boolean;
	/** The w:pStyle value as written. */
	styleId?: string;
}

export interface Paragraph {
	type: 'paragraph';
	/** Structural path in the source, e.g. `body/12`. */
	key: string;
	format: ParagraphFormat;
	formatChange?: { change: string; before: ParagraphFormat };
	inlines: Inline[];
	/** Changes on the paragraph mark: insert, delete, move-from, move-to. */
	markChanges: string[];
}

export interface TableCell {
	key: string;
	blocks: DocBlock[];
	colSpan: number;
	/** 1 unless vertically merged; continuation cells are not listed. */
	rowSpan: number;
	align?: 'left' | 'center' | 'right';
	change?: string;
}

export interface TableRow {
	key: string;
	cells: TableCell[];
	header: boolean;
	/** Row insert and/or delete, outermost first. */
	changes: string[];
	/**
	 * The move changes that together hold everything in a row that is not itself
	 * marked. The row goes only once all of them are carried out: every move-from
	 * accepted, every move-to rejected. While one is undecided the row stays.
	 */
	movedBy?: string[];
}

export interface Table {
	type: 'table';
	key: string;
	rows: TableRow[];
	/**
	 * `before`: the same rows and cell blocks (shared, same keys) in the earlier
	 * layout, set only when the change alters spans, merges or row gaps.
	 * Reject uses `before ?? rows`.
	 */
	formatChange?: { change: string; before?: TableRow[] };
}

/** A block-level part WordPress cannot show (text box, embedded object, …). */
export interface OpaqueBlock {
	type: 'opaque';
	key: string;
	element: string;
	label: string;
}

export type DocBlock = Paragraph | Table | OpaqueBlock;

export interface DocxComment {
	id: string;
	author: string;
	initials?: string;
	date?: string;
	/** Plain text, paragraphs separated by a newline. */
	text: string;
	/** The comment this one replies to (from commentsExtended.xml). */
	parentId?: string;
	resolved?: boolean;
	/** Keys of the paragraphs its range starts and ends in. */
	startKey?: string;
	endKey?: string;
}

export interface FootnoteBody {
	id: string;
	noteType: 'footnote' | 'endnote';
	blocks: DocBlock[];
}

export interface Loss {
	/** `preserved`: not shown, but written back on export. */
	severity: 'preserved' | 'lost';
	/** Stable machine name, e.g. `text-box`, `page-header`. */
	code: string;
	/** Plain sentence for the user. */
	message: string;
	count: number;
	/** Where, when known. */
	keys?: string[];
}

export interface MediaItem {
	part: string;
	contentType: string;
	bytes: Uint8Array;
}

export interface DocxDocument {
	source: Uint8Array;
	title?: string;
	producer: 'word' | 'google-docs' | 'libreoffice' | 'unknown';
	blocks: DocBlock[];
	footnotes: FootnoteBody[];
	changes: Record< string, Change >;
	comments: DocxComment[];
	media: Record< string, MediaItem >;
	losses: Loss[];
}

/** One WordPress note to create: a suggestion or a comment thread. */
export interface NoteSpec {
	/** Temporary id used in the content: `data-suggestion-id`, `commentId`, `noteId`. */
	id: number;
	/** Set for a reply. */
	parent?: number;
	kind: 'suggestion' | 'comment';
	author: string;
	/** ISO 8601 as in the file; undefined when the file has none. */
	date?: string;
	/** Plain text of a comment; '' for a suggestion. */
	text: string;
	resolved?: boolean;
	/** From `_wp_suggestion_status`. A hint: export infers it from the content when absent. */
	decision?: 'accepted' | 'rejected';
	/** The `_wp_suggestion` payload (schemaVersion 2). */
	payload?: {
		schemaVersion: 2;
		blockName: string;
		operations: Array< Record< string, unknown > >;
		/** The same on every note for one change shown in several versions of a paragraph. */
		copyOf?: string;
	};
	/** What export needs to write the original back. */
	word: {
		changeIds?: string[];
		wordIds: string[];
		kind?: ChangeKind;
		author: string;
		initials?: string;
		date?: string;
		commentId?: string;
	};
}

export interface WordPressImport {
	title?: string;
	content: string;
	notes: NoteSpec[];
	/** The `footnotes` post meta: `[{ id, content }]`. */
	footnotes: Array< { id: string; content: string } >;
	/** Media parts the content refers to as `docx-media:<part>`. */
	media: Record< string, MediaItem >;
	losses: Loss[];
	stats: {
		paragraphs: number;
		tables: number;
		suggestions: number;
		comments: number;
		footnotes: number;
		authors: string[];
	};
}

export interface WordPressExportInput {
	content: string;
	/** Notes with the ids used in `content`. `decided` ones are already applied. */
	notes: NoteSpec[];
	footnotes: Array< { id: string; content: string } >;
	source?: Uint8Array;
	title?: string;
	/** Address of the post, which makes full addresses of links within the site. */
	postUrl?: string;
	media?: Record< string, MediaItem >;
}

/** Normalised text and structure: what is compared with the referees. */
export type OutlineNode =
	| {
			type: 'paragraph';
			kind: 'p' | 'li' | `h${ 1 | 2 | 3 | 4 | 5 | 6 }`;
			level?: number;
			text: string;
	  }
	| {
			type: 'table';
			rows: Array<
				Array< { text: string; colSpan: number; rowSpan: number } >
			>;
	  };

export interface Outline {
	nodes: OutlineNode[];
	footnotes: string[];
}
