/** Short ways to write a `DocxDocument` by hand. */
import type {
	Change,
	ChangeKind,
	DocBlock,
	DocxComment,
	DocxDocument,
	FootnoteBody,
	Inline,
	Paragraph,
	ParagraphFormat,
	Table,
	TextFormat,
} from '../../src/core/types.ts';

export function change(
	id: string,
	kind: ChangeKind,
	author = 'Ann',
	extra: Partial< Change > = {}
): Change {
	return {
		id,
		kind,
		author,
		date: '2026-01-02T03:04:05Z',
		wordIds: [ id.replace( /\D/g, '' ) ],
		...extra,
	};
}

// Text, with the changes on it and, after them, its formatting.
export function text(
	value: string,
	changes: string[] = [],
	format: TextFormat = {},
	extra: Partial< Inline > = {}
): Inline {
	return {
		type: 'text',
		text: value,
		changes,
		format,
		comments: [],
		...extra,
	} as Inline;
}

export function footnote( noteId: string, changes: string[] = [] ): Inline {
	return {
		type: 'footnote',
		noteType: 'footnote',
		noteId,
		changes,
		format: {},
		comments: [],
	};
}

let count = 0;

export function paragraph(
	inlines: Array< Inline | string >,
	{
		mark = [],
		format = {},
		...extra
	}: { mark?: string[]; format?: ParagraphFormat } & Partial< Paragraph > = {}
): Paragraph {
	return {
		type: 'paragraph',
		key: `body/${ count++ }`,
		format,
		inlines: inlines.map( ( inline ) =>
			typeof inline === 'string' ? text( inline ) : inline
		),
		markChanges: mark,
		...extra,
	};
}

export function item(
	level: number,
	inlines: Array< Inline | string >,
	options: Parameters< typeof paragraph >[ 1 ] = {}
): Paragraph {
	return paragraph( inlines, {
		format: { list: { ordered: false, level, numId: '1' } },
		...options,
	} );
}

// A table from rows of cells; a row's changes follow its cells.
export function table(
	rows: Array< { cells: Array< Inline[] | string >; changes?: string[] } >
): Table {
	const key = `body/${ count++ }`;
	return {
		type: 'table',
		key,
		rows: rows.map( ( { cells, changes = [] }, r ) => ( {
			key: `${ key }/r${ r }`,
			header: false,
			changes,
			cells: cells.map( ( cell, c ) => ( {
				key: `${ key }/r${ r }/c${ c }`,
				colSpan: 1,
				rowSpan: 1,
				blocks: [
					paragraph( typeof cell === 'string' ? [ cell ] : cell ),
				],
			} ) ),
		} ) ),
	};
}

/** A split and a merge whose text other people changed too. */
export function nestedChanges(): DocxDocument {
	return doc(
		[
			paragraph(
				[ 'one ', text( 'old ', [ 'r1' ] ), text( 'new ', [ 'r2' ] ) ],
				{ mark: [ 'r3' ] }
			),
			paragraph( [
				'two ',
				text(
					'bold',
					[],
					{ bold: true },
					{
						formatChange: { change: 'r4', before: {} },
					}
				),
			] ),
			paragraph( [ 'three ', text( 'gone', [ 'r5' ] ) ], {
				mark: [ 'r6' ],
			} ),
			paragraph( [ 'four ', text( 'more', [ 'r7' ] ) ] ),
		],
		[
			change( 'r1', 'delete', 'Bob' ),
			change( 'r2', 'insert', 'Bob' ),
			change( 'r3', 'insert' ),
			change( 'r4', 'format', 'Cid' ),
			change( 'r5', 'delete', 'Bob' ),
			change( 'r6', 'delete' ),
			change( 'r7', 'insert' ),
		]
	);
}

export function doc(
	blocks: DocBlock[],
	changes: Change[] = [],
	{
		comments = [],
		footnotes = [],
	}: { comments?: DocxComment[]; footnotes?: FootnoteBody[] } = {}
): DocxDocument {
	return {
		source: new Uint8Array(),
		producer: 'word',
		blocks,
		footnotes,
		changes: Object.fromEntries(
			changes.map( ( entry ) => [ entry.id, entry ] )
		),
		comments,
		media: {},
		losses: [],
	};
}
