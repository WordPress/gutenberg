import type { __experimentalUseBorderProps as useBorderProps } from '@wordpress/block-editor';
import type { RichTextData } from '@wordpress/rich-text';

export type TableSectionName = 'head' | 'body' | 'foot';

export type TableCellTag = 'td' | 'th';

export type CellVerticalAlignment = 'top' | 'center' | 'bottom';

export type TableCell = {
	content: string | RichTextData;
	tag: TableCellTag;
	scope?: string;
	align?: string;
	verticalAlignment?: CellVerticalAlignment;
	colspan?: string;
	rowspan?: string;
	testAttr?: string;
};

export type TableRow = {
	cells: TableCell[];
};

export type TableState = {
	head?: TableRow[];
	body?: TableRow[];
	foot?: TableRow[];
};

export type TableAttributes = {
	hasFixedLayout: boolean;
	caption?: string | RichTextData;
	head: TableRow[];
	body: TableRow[];
	foot: TableRow[];
	style?: Parameters< typeof useBorderProps >[ 0 ][ 'style' ];
};

export type DeprecatedTableAttributes = Partial< TableAttributes > & {
	backgroundColor?: string;
};

export type TableCellLocation = {
	sectionName: TableSectionName;
	rowIndex: number;
	columnIndex: number;
	type?: 'cell';
};

export type TableSelection =
	| {
			type: 'cell';
			sectionName: TableSectionName;
			rowIndex: number;
			columnIndex: number;
	  }
	| {
			type: 'column';
			columnIndex: number;
			colspan?: number;
			sectionName?: TableSectionName;
			rowIndex?: number;
	  };

export type SectionProps = {
	type: TableSectionName;
	rows: TableRow[];
};

export type TSectionProps = {
	name: TableSectionName;
} & React.HTMLAttributes< HTMLTableSectionElement >;

export type CellProps = TableCell & {
	name: TableSectionName;
	rowIndex: number;
	columnIndex: number;
	onChange?: ( content: string ) => void;
	setSelectedCell: (
		cell: Extract< TableSelection, { type: 'cell' } >
	) => void;
};

export interface CellPosition {
	columnIndex: number;
	colspan: number;
	rowspan: number;
}

export interface CellCoverage {
	rowIndex: number;
	cellIndex: number;
	start: number;
	end: number;
}

export type TablePasteSchemaArgs = {
	phrasingContentSchema: Record< string, unknown >;
};
