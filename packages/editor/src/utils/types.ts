import type { Attachment, uploadMedia } from '@wordpress/media-utils';

export interface TemplateItem {
	title?: string;
}

export interface TermInput {
	id: number | string;
	parent?: number | string;
	name?: string;
}

export type TermTreeNode< T extends TermInput = TermInput > = T & {
	parent: number | string | undefined;
	children: TermTreeNode< T >[];
};

export interface TermWithName {
	name: string;
}

export type DeviceType = 'Desktop' | 'Tablet' | 'Mobile';

export type ViewportSetting =
	string | { breakpoint?: string; preview?: string };

export interface ViewportSettings {
	mobile?: ViewportSetting;
	tablet?: ViewportSetting;
}

export interface SiteSettings {
	page_on_front?: number;
	page_for_posts?: number;
	page_for_privacy_policy?: number;
}

export type UploadMediaArgs = Parameters< typeof uploadMedia >[ 0 ];

export interface MediaUploadArgs {
	additionalData?: UploadMediaArgs[ 'additionalData' ];
	allowedTypes?: UploadMediaArgs[ 'allowedTypes' ];
	filesList: UploadMediaArgs[ 'filesList' ];
	maxUploadFileSize?: number;
	onError?: ( message: string ) => void;
	onFileChange?: UploadMediaArgs[ 'onFileChange' ];
	onSuccess?: UploadMediaArgs[ 'onFileChange' ];
	multiple?: boolean;
	isTransportOnly?: boolean;
}

export interface CurrentPost {
	id?: number | string;
	wp_id?: number;
}

export interface EditorMediaSettings {
	allowedMimeTypes?: Record< string, string > | null;
	maxUploadFileSize?: number;
}

export interface MediaSideloadFromUrlArgs {
	url: string;
	onSuccess?: ( attachment: Attachment ) => void;
	onError?: ( message: unknown ) => void;
}
