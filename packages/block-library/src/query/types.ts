import type { Dispatch, SetStateAction } from 'react';
import type {
	Block,
	BlockEditProps,
	BlockSaveProps,
	BlockTypeIcon,
} from '@wordpress/blocks';
import type { Taxonomy } from '@wordpress/core-data';

export interface TaxQueryTerms {
	[ taxonomy: string ]: number[] | undefined;
}

export interface QueryTaxQuery {
	include?: TaxQueryTerms;
	exclude?: TaxQueryTerms;
}

export interface QueryParameters {
	perPage?: number | null;
	pages?: number | string;
	offset?: number | string;
	postType: string;
	order?: string;
	orderBy?: string;
	author?: string;
	search?: string;
	exclude?: number[];
	sticky?: string;
	inherit?: boolean;
	taxQuery?: QueryTaxQuery | null;
	parents?: number[];
	format?: string[];
	excludeCurrent?: boolean | null;
	matchCurrentPostType?: boolean;
}

export interface QueryAttributes extends Record< string, unknown > {
	queryId?: number;
	query: QueryParameters;
	tagName: string;
	namespace?: string;
	enhancedPagination: boolean;
}

export interface QueryContext {
	templateSlug?: string;
	postType?: string;
}

export type QueryEditProps = BlockEditProps< QueryAttributes > & {
	context: QueryContext;
};

export type QuerySaveProps = BlockSaveProps< QueryAttributes >;

export type SetQuery = ( newQuery: Partial< QueryParameters > ) => void;

export interface IHasNameAndId {
	/** The entity's id. */
	id: string | number;
	/** The entity's name. */
	name: string;
}

/**
 * The object used in Query block that contains info and helper mappings
 * from an array of IHasNameAndId objects.
 */
export interface QueryEntitiesInfo< T extends IHasNameAndId = IHasNameAndId > {
	/** The array of entities. */
	entities: T[];
	/** Object mapping with the id as key and the entity as value. */
	mapById: Record< string, T >;
	/** Object mapping with the name as key and the entity as value. */
	mapByName: Record< string, T >;
	/** Array with the entities' names. */
	names: string[];
}

export interface OrderByOption {
	label: string;
	value: string;
}

export interface QueryBlockPattern {
	name: string;
	title?: string;
	blocks: Block[];
	[ key: string ]: unknown;
}

export interface QueryContentProps extends QueryEditProps {
	openPatternSelectionModal: () => void;
}

export interface QueryPlaceholderProps extends QueryEditProps {
	openPatternSelectionModal: () => void;
}

export interface QueryVariationPickerProps {
	clientId: string;
	attributes: QueryAttributes;
	icon?: BlockTypeIcon;
	label?: string;
}

export interface QueryToolbarProps {
	clientId: string;
	attributes: QueryAttributes;
	hasInnerBlocks: boolean;
}

export interface PatternSelectionModalProps {
	clientId: string;
	attributes: QueryAttributes;
	setIsPatternSelectionModalOpen: Dispatch< SetStateAction< boolean > >;
}

export interface PatternSelectionProps {
	clientId: string;
	attributes: QueryAttributes;
	showTitlesAsTooltip?: boolean;
	showSearch?: boolean;
}

export interface QueryInspectorControlsProps {
	name: string;
	attributes: QueryAttributes;
	setQuery: SetQuery;
	setAttributes: QueryEditProps[ 'setAttributes' ];
	clientId: string;
	isSingular: boolean;
	canMatchPostType: boolean;
	shouldExcludeCurrentPost: boolean;
}

export interface AuthorControlProps {
	value?: string;
	onChange: SetQuery;
}

export interface EnhancedPaginationControlProps {
	enhancedPagination: boolean;
	setAttributes: QueryEditProps[ 'setAttributes' ];
	clientId: string;
}

export interface FormatControlsProps {
	onChange: SetQuery;
	query: QueryParameters;
}

export interface OffsetControlProps {
	offset?: number | string;
	onChange: SetQuery;
}

export interface OrderControlProps {
	order?: string;
	orderBy?: string;
	orderByOptions: OrderByOption[] | undefined;
	onChange: SetQuery;
}

export interface PagesControlProps {
	pages?: number | string;
	onChange: SetQuery;
}

export interface ParentControlProps {
	parents?: number[];
	postType: string;
	onChange: SetQuery;
}

export interface PerPageControlProps {
	perPage?: number | null;
	offset?: number | string;
	onChange: SetQuery;
}

export interface StickyControlProps {
	value?: string;
	onChange: ( value: string ) => void;
}

export interface TaxonomyControlsProps {
	onChange: SetQuery;
	query: QueryParameters;
}

export interface TaxonomyItemProps {
	taxonomy: Taxonomy< 'edit' >;
	termIds: number[];
	oppositeTermIds: number[];
	onChange: ( newTermIds: number[] ) => void;
	label: string;
}

export interface TermItem {
	value: string;
	label: string;
	description?: string;
}

export interface TokenValue {
	id: string | number;
	value: string;
}

export interface DeprecatedQueryV1Attributes extends Record< string, unknown > {
	queryId?: number;
	query: Record< string, unknown >;
	layout?: {
		type?: string;
		inherit?: boolean;
		contentSize?: string | null;
		[ key: string ]: unknown;
	};
	displayLayout?: {
		type?: string;
		columns?: number;
		[ key: string ]: unknown;
	};
	tagName?: string;
	namespace?: string;
	enhancedPagination?: boolean;
	style?: Record< string, unknown > & {
		color?: Record< string, unknown >;
		elements?: {
			link?: Record< string, unknown >;
			[ key: string ]: unknown;
		};
	};
	backgroundColor?: string;
	gradient?: string;
	textColor?: string;
}

export interface QueryViewContext {
	url?: string;
}

export interface LimitedTermCountProps {
	isSearch: boolean;
	shown: number;
	total: number;
}

export interface FlatTerm {
	id: number;
	name: string;
}

export interface HierarchicalTerm extends FlatTerm {
	parent: number;
}

export interface AuthorTokenValue {
	value: string;
	id?: string | number;
}

export interface ParentTokenValue {
	value: string;
	id?: number;
}
