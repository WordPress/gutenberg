export interface PostTypeLabels {
	item_trashed: string;
	item_reverted_to_draft: string;
	item_published: string;
	item_published_privately: string;
	item_scheduled: string;
	item_updated: string;
	item_draft_saved?: string;
	view_item: string;
}

export interface PostTypeObject {
	viewable?: boolean;
	labels?: PostTypeLabels;
}

export interface NoticeAction {
	label: string;
	url?: string;
	openInNewTab: boolean;
}

export interface PostData {
	status?: string;
	type?: string;
	link?: string;
}

export interface SaveSuccessData {
	previousPost: PostData;
	post: PostData;
	postType: PostTypeObject & { labels: PostTypeLabels };
	options?: { isAutosave?: boolean };
}

export interface SaveError {
	code?: string | number;
	message?: string;
}

export interface SaveFailData {
	post: { status?: string };
	edits: { status?: string; [ key: string ]: unknown };
	error: SaveError;
	options?: { isAutosave?: boolean };
}

export interface TrashFailData {
	error: SaveError;
}

export interface TemplateOrTemplatePart {
	source?: string;
	plugin?: string;
	has_theme_file?: boolean;
}

export interface LocalAutosaveBackup {
	post_title: string;
	content: string;
	excerpt: string;
	time: number;
	[ key: string ]: unknown;
}
