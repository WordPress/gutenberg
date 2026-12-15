import type { HTMLAttributes } from 'react';
import type { StyledBlockAttributes } from '../utils/types';

export interface ListAttributes extends StyledBlockAttributes {
	ordered?: boolean;
	values?: string;
	type?: string;
	start?: number;
	reversed?: boolean;
	placeholder?: string;
	anchor?: string;
	direction?: string;
}

export interface OrderedListSettingsProps {
	setAttributes: ( attrs: Partial< ListAttributes > ) => void;
	reversed?: boolean;
	start?: number;
	type?: string;
}

export interface TagNameProps extends HTMLAttributes<
	HTMLOListElement | HTMLUListElement
> {
	ordered?: boolean;
	reversed?: boolean;
	start?: number;
}

export interface IndentUIProps {
	clientId: string;
}

export interface ListContentSchemaArgs {
	phrasingContentSchema: Record< string, unknown >;
}

export interface ListTransformBlockAttributes {
	content?: string;
	anchor?: string;
	direction?: string;
}
