import type { RichTextData } from '@wordpress/rich-text';

export type FileAttributes = {
	id?: number;
	blob?: string;
	uploadId?: string;
	href?: string;
	fileId?: string;
	fileName?: string | RichTextData;
	textLinkHref?: string;
	textLinkTarget?: string | false;
	showDownloadButton: boolean;
	downloadButtonText?: string | RichTextData;
	displayPreview?: boolean;
	previewHeight: number;
};

export interface FileBlockInspectorProps {
	hrefs: {
		href: string;
		textLinkHref?: string;
		attachmentPage?: string;
	};
	openInNewWindow: boolean;
	showDownloadButton: boolean;
	changeLinkDestinationOption: ( newHref: string ) => void;
	changeOpenInNewWindow: ( newValue: boolean ) => void;
	changeShowDownloadButton: ( newValue: boolean ) => void;
	displayPreview?: boolean;
	changeDisplayPreview: ( newValue: boolean ) => void;
	previewHeight: number;
	changePreviewHeight: ( newValue?: number ) => void;
}

export interface MediaFile {
	id?: number;
	url?: string;
	title?: string;
	mime?: string;
	mime_type?: string;
}

export interface ClipboardToolbarButtonProps {
	text: string;
	disabled?: boolean;
}

export type WindowWithActiveX = Window & {
	ActiveXObject?: new ( type: string ) => unknown;
};

export interface FileMediaTransformSourceAttributes {
	src?: string;
	url?: string;
	caption?: string;
	id?: number;
	anchor?: string;
}
