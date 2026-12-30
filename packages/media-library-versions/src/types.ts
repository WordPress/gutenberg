export interface ImageVersion {
	id: number;
	label: string;
	title: string;
	isOriginal: boolean;
	isCurrent: boolean;
	canSetCurrent: boolean;
	width: number;
	height: number;
	date: string;
	thumbnail: string;
	editLink: string;
}

/**
 * The parts of WordPress's Backbone media library that this package relies on.
 */
export interface AttachmentModel {
	id: number;
	get: ( key: string ) => any;
	set: ( attributes: Record< string, unknown > ) => void;
	fetch: () => PromiseLike< unknown >;
}

export interface AttachmentCollection {
	get: ( id: number ) => AttachmentModel | undefined;
	add: ( model: AttachmentModel ) => void;
	remove: ( models: AttachmentModel[] ) => void;
	findIndex: ( test: ( model: AttachmentModel ) => boolean ) => number;
	on: ( event: string, callback: ( model: AttachmentModel ) => void ) => void;
	mirroring?: AttachmentCollection;
}

export interface EditAttachmentsFrame {
	model: AttachmentModel;
	library: AttachmentCollection;
	el: HTMLElement;
	modal: { on: ( event: string, callback: () => void ) => void };
	trigger: ( event: string, model: AttachmentModel ) => void;
}

export interface AttachmentView {
	el: HTMLElement;
	model: AttachmentModel;
	controller: EditAttachmentsFrame;
}
