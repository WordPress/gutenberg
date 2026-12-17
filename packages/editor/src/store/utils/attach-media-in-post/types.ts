import type { store as coreStore } from '@wordpress/core-data';
import type { PostTypeObject } from '../types';

export type { PostTypeObject };

export interface MediaBlock {
	name: string;
	attributes?: Record< string, unknown >;
	innerBlocks: MediaBlock[];
}

export interface AttachmentRecord {
	id: number;
	post?: number | null;
}

export interface MediaAttachRegistry {
	select: ( store: typeof coreStore ) => {
		getCachedResolvers: () => {
			getEntityRecords: Map< unknown[], unknown > | undefined;
		};
	};
	resolveSelect: ( store: typeof coreStore ) => {
		getPostType: (
			postType: string
		) => Promise< PostTypeObject | undefined >;
		getEntityRecords: (
			kind: string,
			name: string,
			query: Record< string, unknown >
		) => Promise< AttachmentRecord[] | undefined >;
	};
	dispatch: ( store: typeof coreStore ) => {
		invalidateResolution: ( selectorName: string, args: unknown[] ) => void;
		saveEntityRecord: (
			kind: string,
			name: string,
			record: Record< string, unknown >
		) => Promise< unknown >;
	};
}

export interface PostToAttachMedia {
	id: number;
	type: string;
	blocks: MediaBlock[];
	previousContent?: string;
}
