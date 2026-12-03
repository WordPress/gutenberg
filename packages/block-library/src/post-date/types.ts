import type { StyledBlockAttributes } from '../utils/types';

export interface PostDateMetadata {
	bindings?: {
		datetime?: {
			source?: string;
			args?: {
				field?: string;
				key?: string;
				[ key: string ]: unknown;
			};
			[ key: string ]: unknown;
		};
		[ key: string ]: unknown;
	};
	[ key: string ]: unknown;
}

export interface PostDateAttributes extends StyledBlockAttributes {
	datetime?: string | Date | null;
	format?: string | null;
	isLink?: boolean;
	className?: string;
	displayType?: string;
	metadata?: PostDateMetadata;
}

export interface PostDateContext {
	postId?: number;
	postType?: string;
	queryId?: number;
}
