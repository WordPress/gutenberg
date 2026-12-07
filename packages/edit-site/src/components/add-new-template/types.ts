import type { ReactElement, RefObject } from 'react';
import type { Type } from '@wordpress/core-data';

export interface IHasNameAndId {
	/**
	 * The entity's id.
	 */
	id: string | number;
	/**
	 * The entity's name.
	 */
	name: string;
}

export interface EntitiesInfo {
	/**
	 * If an entity has available records(posts, terms, etc..).
	 */
	hasEntities: boolean;
	/**
	 * An array of the existing entities ids.
	 */
	existingEntitiesIds: number[];
}

/**
 * The post types endpoint returns `has_archive` and `icon`, which the `Type`
 * entity type does not declare.
 */
export type PublicPostType = Type & {
	has_archive?: boolean | string;
	icon?: string | null;
};

export interface TemplateMenuItem {
	slug: string;
	title: string;
	description: string;
	icon?: string | ReactElement;
	templatePrefix?: string;
	onClick?: ( template: TemplateMenuItem ) => void;
}

export interface SpecificTemplate {
	title: string;
	slug: string;
	templatePrefix: string;
}

export interface EntityConfig {
	recordNamePath?: string;
	queryArgs: ( options: { search?: string } ) => Record< string, unknown >;
	getSpecificTemplate: ( suggestion: { slug: string } ) => SpecificTemplate;
}

export interface EntityForSuggestions {
	type: string;
	slug: string;
	config: EntityConfig;
	labels: Record< string, string >;
	hasGeneralTemplate: boolean;
	template: TemplateMenuItem;
}

export type OnClickMenuItem = ( entity: EntityForSuggestions ) => void;

export interface TemplateToCreate {
	slug: string;
	title: string;
	description?: string;
	templatePrefix?: string;
}

export type CreateTemplate = (
	template: TemplateToCreate,
	isWPSuggestion?: boolean
) => Promise< void >;

export interface AddCustomGenericTemplateModalContentProps {
	createTemplate: CreateTemplate;
	onBack: () => void;
}

export interface Suggestion extends IHasNameAndId {
	slug: string;
	link?: string;
}

export interface SuggestionListProps {
	entityForSuggestions: EntityForSuggestions;
	onSelect: CreateTemplate;
}

export interface SuggestionListItemProps extends SuggestionListProps {
	suggestion: Suggestion;
	search: string;
}

export interface AddCustomTemplateModalContentProps extends SuggestionListProps {
	onBack: () => void;
	containerRef: RefObject< HTMLDivElement | null >;
}

export interface TemplateListItemProps {
	title: string;
	className: string;
	description?: string;
	icon: ReactElement;
	onClick: () => void;
}

export interface NewTemplateModalProps {
	onClose: () => void;
}
