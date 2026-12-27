export interface TextColumnContent {
	children?: string;
}

export interface TextColumnsAttributes extends Record< string, unknown > {
	/**
	 * Content items for each text column.
	 */
	content: TextColumnContent[];

	/**
	 * Number of columns.
	 */
	columns: number;

	/**
	 * Column alignment width.
	 */
	width?: string;
}
