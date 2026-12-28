/**
 * The text and structure left after accepting or rejecting every tracked
 * change, computed from the neutral model.
 */
import type {
	ChangeKind,
	DocBlock,
	DocxDocument,
	Inline,
	Outline,
	OutlineNode,
	Paragraph,
	ParagraphFormat,
	Table,
} from './types.ts';

export type Decision = 'accept' | 'reject';

const REMOVED: Record< Decision, Set< ChangeKind > > = {
	accept: new Set( [
		'delete',
		'move-from',
		'paragraph-delete',
		'row-delete',
		'cell-delete',
	] ),
	reject: new Set( [
		'insert',
		'move-to',
		'paragraph-insert',
		'row-insert',
		'cell-insert',
	] ),
};

/**
 * Text of an inline in an outline.
 * @param inline
 */
function inlineText( inline: Inline ): string {
	switch ( inline.type ) {
		case 'text':
			return inline.text;
		case 'tab':
			return '\t';
		case 'break':
			return inline.kind === 'line' ? '\n' : '';
		case 'opaque':
			return inline.element === 'w:checkBox' ? inline.label : '';
	}
	return '';
}

interface Flow {
	text: string;
	/** Whether anything is left, pictures and objects included. */
	filled: boolean;
	paragraph: Paragraph;
}

export function outlineOf( doc: DocxDocument, decision: Decision ): Outline {
	const removed = ( ids: Array< string | undefined > ) =>
		ids.some(
			( id ) =>
				id !== undefined &&
				doc.changes[ id ] &&
				REMOVED[ decision ].has( doc.changes[ id ].kind )
		);
	const formatOf = ( paragraph: Paragraph ): ParagraphFormat =>
		decision === 'reject' && paragraph.formatChange
			? paragraph.formatChange.before
			: paragraph.format;
	const usedNotes = new Set< string >();

	const paragraphNode = ( flow: Flow ): OutlineNode => {
		const format = formatOf( flow.paragraph );
		if ( format.heading ) {
			return {
				type: 'paragraph',
				kind: `h${ format.heading as 1 | 2 | 3 | 4 | 5 | 6 }`,
				text: flow.text,
			};
		}
		return format.list
			? {
					type: 'paragraph',
					kind: 'li',
					level: format.list.level,
					text: flow.text,
				}
			: { type: 'paragraph', kind: 'p', text: flow.text };
	};

	const flowNodes = ( blocks: DocBlock[] ): OutlineNode[] => {
		const nodes: OutlineNode[] = [];
		// Text whose paragraph mark is gone: it joins the next paragraph.
		let open: Flow | undefined;
		const close = () => {
			// What is left when no paragraph follows to join.
			if ( open?.filled ) {
				nodes.push( paragraphNode( open ) );
			}
			open = undefined;
		};
		for ( const block of blocks ) {
			if ( block.type === 'opaque' ) {
				close();
				continue;
			}
			if ( block.type === 'table' ) {
				// Google Docs never joins text across a table, not even a
				// removed one. (Word does when the table goes too.)
				close();
				const table = tableNode( block );
				if ( table ) {
					nodes.push( table );
				}
				continue;
			}
			const kept = block.inlines.filter(
				( inline ) => ! removed( inline.changes )
			);
			for ( const inline of kept ) {
				if ( inline.type === 'footnote' ) {
					usedNotes.add( `${ inline.noteType }/${ inline.noteId }` );
				}
			}
			const flow: Flow = {
				text: ( open?.text ?? '' ) + kept.map( inlineText ).join( '' ),
				filled: !! open?.filled || kept.length > 0,
				// The last paragraph mark decides what the paragraph is.
				paragraph: block,
			};
			open = undefined;
			if ( removed( block.markChanges ) ) {
				open = flow;
			} else {
				nodes.push( paragraphNode( flow ) );
			}
		}
		close();
		return nodes;
	};

	const tableNode = ( table: Table ): OutlineNode | undefined => {
		interface Slot {
			text: string;
			colSpan: number;
			rowSpan: number;
			column: number;
		}
		const source =
			decision === 'reject'
				? ( table.formatChange?.before ?? table.rows )
				: table.rows;
		const rows: Slot[][] = [];
		const gone: boolean[] = source.map(
			( row ) =>
				removed( row.changes ) ||
				( !! row.movedBy?.length &&
					row.movedBy.every( ( id ) => removed( [ id ] ) ) )
		);
		// Cells of earlier rows that still cover this one: column → rows left.
		const covered = new Map< number, { left: number; span: number } >();
		// Merged cells whose first row is gone move to the next row.
		let orphans: Array< { slot: Slot; from: number; to: number } > = [];
		source.forEach( ( row, at ) => {
			const slots: Slot[] = [];
			let column = 0;
			const skip = () => {
				for (
					let cover = covered.get( column );
					cover && cover.left > 0;
					cover = covered.get( column )
				) {
					cover.left--;
					column += cover.span;
				}
			};
			for ( const cell of row.cells ) {
				skip();
				const last = at + cell.rowSpan - 1;
				let rowSpan = 0;
				for ( let i = at; i <= last; i++ ) {
					rowSpan += gone[ i ] ? 0 : 1;
				}
				if ( cell.rowSpan > 1 ) {
					covered.set( column, {
						left: cell.rowSpan - 1,
						span: cell.colSpan,
					} );
				}
				const slot = {
					text: '',
					colSpan: cell.colSpan,
					rowSpan,
					column,
				};
				if ( removed( [ cell.change ] ) ) {
					column += cell.colSpan;
					continue;
				}
				if ( gone[ at ] ) {
					if ( rowSpan > 0 ) {
						orphans.push( { slot, from: at + 1, to: last } );
					}
				} else {
					slot.text = flowNodes( cell.blocks )
						.map( nodeText )
						.join( '\n' );
					slots.push( slot );
				}
				column += cell.colSpan;
			}
			skip();
			if ( gone[ at ] ) {
				return;
			}
			for ( const orphan of orphans ) {
				if ( orphan.from <= at && at <= orphan.to ) {
					slots.push( orphan.slot );
				}
			}
			orphans = [];
			slots.sort( ( a, b ) => a.column - b.column );
			if ( slots.length ) {
				rows.push( slots );
			}
		} );
		return rows.length
			? {
					type: 'table',
					rows: rows.map( ( slots ) =>
						slots.map( ( { text, colSpan, rowSpan } ) => ( {
							text,
							colSpan,
							rowSpan,
						} ) )
					),
				}
			: undefined;
	};

	const nodes = flowNodes( doc.blocks );
	const footnotes: string[] = [];
	for ( const note of doc.footnotes ) {
		if ( usedNotes.has( `${ note.noteType }/${ note.id }` ) ) {
			footnotes.push(
				flowNodes( note.blocks ).map( nodeText ).join( '\n' ).trim()
			);
		}
	}
	return { nodes, footnotes };
}

function nodeText( node: OutlineNode ): string {
	return node.type === 'paragraph'
		? node.text
		: node.rows
				.flatMap( ( row ) => row.map( ( cell ) => cell.text ) )
				.join( '\n' );
}
