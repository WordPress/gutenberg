export interface HtmlAttributes extends Record< string, unknown > {
	/**
	 * Custom HTML content.
	 */
	content?: string;
}

export interface HTMLEditPreviewProps {
	content: string;
	isSelected?: boolean;
}

export interface HTMLEditModalProps {
	onRequestClose: () => void;
	content?: string;
	onUpdate: ( content: string ) => void;
}

export interface SerializeContentSections {
	html?: string;
	css?: string;
	js?: string;
}
