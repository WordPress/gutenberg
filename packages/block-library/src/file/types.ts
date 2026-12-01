import type { RichTextData } from '@wordpress/rich-text';

export type FileAttributes = {
	id?: number;
	blob?: string;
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
