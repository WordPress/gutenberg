import { createBlock } from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import { normalizeRowColSpan } from './utils';
import type {
	TableCell,
	TableCellTag,
	TableRow,
	TableSectionName,
} from './types';

type TablePasteSchemaArgs = {
	phrasingContentSchema: Record< string, unknown >;
};

const tableContentPasteSchema = ( {
	phrasingContentSchema,
}: TablePasteSchemaArgs ) => ( {
	tr: {
		allowEmpty: true,
		children: {
			th: {
				allowEmpty: true,
				children: phrasingContentSchema,
				attributes: [ 'scope', 'colspan', 'rowspan', 'style' ],
			},
			td: {
				allowEmpty: true,
				children: phrasingContentSchema,
				attributes: [ 'colspan', 'rowspan', 'style' ],
			},
		},
	},
} );

const tablePasteSchema = ( args: TablePasteSchemaArgs ) => ( {
	table: {
		children: {
			thead: {
				allowEmpty: true,
				children: tableContentPasteSchema( args ),
			},
			tfoot: {
				allowEmpty: true,
				children: tableContentPasteSchema( args ),
			},
			tbody: {
				allowEmpty: true,
				children: tableContentPasteSchema( args ),
			},
		},
	},
} );

const transforms: BlockConfiguration[ 'transforms' ] = {
	from: [
		{
			type: 'raw',
			selector: 'table',
			schema: tablePasteSchema,
			transform: ( node ) => {
				const attributes = Array.from( node.children ).reduce<
					Partial< Record< TableSectionName, TableRow[] > >
				>( ( sectionAcc, section ) => {
					if ( ! section.children.length ) {
						return sectionAcc;
					}

					const sectionName = section.nodeName
						.toLowerCase()
						.slice( 1 ) as TableSectionName;

					const sectionAttributes = Array.from(
						section.children
					).reduce< TableRow[] >( ( rowAcc, row ) => {
						if ( ! row.children.length ) {
							return rowAcc;
						}

						const rowAttributes = Array.from( row.children ).reduce<
							TableCell[]
						>( ( colAcc, col ) => {
							const rowspan = normalizeRowColSpan(
								col.getAttribute( 'rowspan' )
							);
							const colspan = normalizeRowColSpan(
								col.getAttribute( 'colspan' )
							);

							const { textAlign } =
								( col as HTMLElement ).style || {};

							let align: string | undefined;
							if (
								textAlign === 'left' ||
								textAlign === 'center' ||
								textAlign === 'right'
							) {
								align = textAlign;
							}

							colAcc.push( {
								tag: col.nodeName.toLowerCase() as TableCellTag,
								content: col.innerHTML,
								rowspan,
								colspan,
								align,
							} );

							return colAcc;
						}, [] );

						rowAcc.push( {
							cells: rowAttributes,
						} );

						return rowAcc;
					}, [] );

					sectionAcc[ sectionName ] = sectionAttributes;
					return sectionAcc;
				}, {} );

				return createBlock( 'core/table', attributes );
			},
		},
	],
};

export default transforms;
