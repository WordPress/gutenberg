import type { ComponentProps } from 'react';
import type { BlockEditProps, BlockSaveProps } from '@wordpress/blocks';
import type { FormTokenField } from '@wordpress/components';
import type { InputControl } from '@wordpress/ui';

export interface TermQuery {
	perPage: number;
	taxonomy: string;
	order: string;
	orderBy: string;
	include: number[];
	hideEmpty: boolean;
	showNested: boolean;
	inherit: boolean;
}

export interface TermsQueryAttributes extends Record< string, unknown > {
	/**
	 * Query parameters for fetching taxonomy terms.
	 */
	termQuery: TermQuery;
	/**
	 * HTML element tag name for the wrapper.
	 */
	tagName: string;
}

export interface TermsQueryContext {
	templateSlug?: string;
}

export type TermsQueryEditProps = BlockEditProps< TermsQueryAttributes > & {
	context: TermsQueryContext;
};

export type TermsQuerySaveProps = BlockSaveProps< TermsQueryAttributes >;

export type SetQuery = ( newQuery: Partial< TermQuery > ) => void;

export interface TermsQueryInspectorControlsProps {
	attributes: TermsQueryAttributes;
	setQuery: SetQuery;
	setAttributes: TermsQueryEditProps[ 'setAttributes' ];
	clientId: string;
	templateSlug?: string;
}

export interface AdvancedControlsProps {
	TagName: string;
	setAttributes: TermsQueryEditProps[ 'setAttributes' ];
	clientId: string;
}

export interface EmptyTermsControlProps {
	label: string;
	value: boolean;
	onChange: ( value: boolean ) => void;
}

export interface InheritControlProps {
	value: boolean;
	onChange: SetQuery;
	label: string;
}

export interface MaxTermsControlProps extends Omit<
	ComponentProps< typeof InputControl >,
	'value' | 'onChange' | 'onValueChange' | 'type'
> {
	value: number;
	onChange: ( value?: number ) => void;
}

export interface NestedTermsControlProps {
	label: string;
	value: boolean;
	onChange: ( value: boolean ) => void;
	disabled?: boolean;
	help?: string;
}

export interface OrderControlProps {
	label: string;
	orderBy: string;
	order: string;
	onChange: ( newOrderBy: string, newOrder: string ) => void;
	disabled?: boolean;
	help?: string;
}

export interface TaxonomyControlProps {
	label: string;
	value: string;
	onChange: ( value: string ) => void;
}

export interface TermRecord {
	id: number;
	name: string;
}

export interface TokenValue {
	id: number;
	value: string;
}

export interface TermTokenValue {
	value: string;
	id?: number;
}

export interface IncludeControlProps extends Omit<
	ComponentProps< typeof FormTokenField >,
	'value' | 'onInputChange' | 'suggestions' | 'onChange'
> {
	value: number[];
	taxonomy: string;
	onChange: ( value: number[] ) => void;
}
