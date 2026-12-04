import type {
	select as dataSelect,
	dispatch as dataDispatch,
} from '@wordpress/data';

export type BindingSelect = typeof dataSelect;
export type BindingDispatch = typeof dataDispatch;

export interface BindingEntry< TArgs = Record< string, unknown > > {
	args: TArgs;
	newValue?: unknown;
	[ key: string ]: unknown;
}

export interface PatternOverrideBindingEntry {
	args?: Record< string, unknown >;
	newValue?: unknown;
	[ key: string ]: unknown;
}

export interface PatternBlockAttributes {
	metadata?: { name?: string };
	[ key: string ]: unknown;
}

export interface PatternOverridesContext {
	'pattern/overrides'?: Record< string, Record< string, unknown > >;
}

export interface PatternBlock {
	clientId: string;
	attributes?: {
		metadata?: {
			name?: string;
		};
		[ key: string ]: unknown;
	};
	innerBlocks: PatternBlock[];
}

export interface PostDataContext {
	postId?: number | string;
	postType?: string;
	query?: unknown;
	queryId?: unknown;
	postIsReadOnly?: boolean;
	[ key: string ]: unknown;
}

export type PostMetaContext = PostDataContext;

export interface RegisteredPostMetaItem {
	title?: string;
	default?: unknown;
	type?: string;
}

export interface PostMetaField {
	label: string;
	args: { key: string };
	default?: unknown;
	type?: string;
}

export interface TermDataContext {
	taxonomy?: string;
	termId?: number | string;
	termData?: Record< string, unknown >;
	termQuery?: unknown;
	[ key: string ]: unknown;
}
