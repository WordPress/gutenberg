import type { Block, BlockEditProps } from '@wordpress/blocks';
import type { ReactNode, RefObject } from 'react';
import type { NavigationColorContext } from '../navigation/types';

export interface NavigationLinkMetadata {
	bindings?: {
		url?: {
			source?: string | null;
			args?: Record< string, unknown > | null;
		};
		[ key: string ]: unknown;
	};
	[ key: string ]: unknown;
}

export interface NavigationLinkAttributes extends Record< string, unknown > {
	/**
	 * Link text.
	 */
	label?: string;
	/**
	 * The type such as post, page, tag, category and other custom types.
	 */
	type?: string;
	description?: string;
	/**
	 * The relationship of the linked URL.
	 */
	rel?: string;
	/**
	 * A post or term id.
	 */
	id?: number | null;
	/**
	 * Sets link target to _blank when true.
	 */
	opensInNewTab?: boolean;
	/**
	 * Link href.
	 */
	url?: string;
	/**
	 * Link title attribute.
	 */
	title?: string;
	/**
	 * Kind is used to differentiate between term and post ids to check post draft status.
	 */
	kind?: string;
	isTopLevelLink?: boolean;
	metadata?: NavigationLinkMetadata;
}

export interface NavigationLinkEntityRecord {
	id?: number | string | null;
	status?: string;
	link?: string;
	name?: string;
	title?: {
		rendered?: string;
		raw?: string;
	};
	[ key: string ]: unknown;
}

export interface NavigationLinkUpdatedValue {
	title?: string;
	label?: string;
	url?: string;
	opensInNewTab?: boolean;
	id?: number | string | null;
	kind?: string;
	type?: string;
}

export interface ControlsProps {
	attributes: NavigationLinkAttributes;
	setAttributes: BlockEditProps< NavigationLinkAttributes >[ 'setAttributes' ];
	clientId: string;
	isLinkEditable?: boolean;
}

export interface DraftHelpTextProps {
	type?: string;
	kind?: string;
}

export interface NavigationLinkEditorSettings {
	onNavigateToEntityRecord?: ( args: {
		postId: number | string;
		postType?: string;
	} ) => void;
}

export interface SavedPageRecord {
	id: number;
	title: {
		rendered: string;
	};
	link: string;
	status: string;
}

export interface TransformSuggestionsOptions {
	isInitialSuggestions?: boolean;
	searchTerm?: string;
}

export interface InvalidDraftDisplayProps {
	label?: string;
	isInvalid?: boolean;
	isDraft?: boolean;
	className?: string;
}

export interface UseEntityBindingOptions {
	clientId: string;
	attributes: Pick<
		NavigationLinkAttributes,
		'metadata' | 'id' | 'kind' | 'type'
	>;
}

export interface UseHandleLinkChangeOptions {
	clientId: string;
	attributes: NavigationLinkAttributes;
	setAttributes: BlockEditProps< NavigationLinkAttributes >[ 'setAttributes' ];
	allowTextUpdate?: boolean;
}

export interface LinkSuggestionItem {
	id?: string | number;
	blockItemId?: string;
	type?: string;
	title?: string;
	icon?: ReactNode;
	typeLabel?: string;
	[ key: string ]: unknown;
}

export interface InserterBlockItem {
	id: string;
	name: string;
	title: string;
	keywords?: string[];
	icon?: unknown;
	isDisabled?: boolean;
	initialAttributes?: Record< string, unknown >;
	innerBlocks?: unknown[];
}

export interface UseBlockSuggestionsOptions {
	clientId: string;
	isEnabled: boolean;
	allowedBlockNames?: string[];
	onBlockInsert?: ( block: Block ) => void;
	onClose?: () => void;
}

export interface BackButtonProps {
	className: string;
	onBack: () => void;
}

export interface DialogWrapperProps {
	className: string;
	title: string;
	description: string;
	onBack: () => void;
	children?: ReactNode;
}

export interface LinkUIBlockInserterProps {
	clientId: string;
	onBack: () => void;
	onBlockInsert?: ( block: Block ) => void;
}

export interface CreatedPageLink {
	id: number;
	type: string;
	title: string;
	url: string;
	kind: string;
	status: string;
}

export interface LinkUIPageCreatorProps {
	postType: string;
	onBack: () => void;
	onPageCreated: ( pageLink: CreatedPageLink ) => void;
	initialTitle?: string;
}

export interface LinkUIProps {
	link: NavigationLinkAttributes;
	entity?: {
		entityRecord?: NavigationLinkEntityRecord | null;
		hasBinding?: boolean;
		isEntityAvailable?: boolean;
		isEntityHomepage?: boolean;
	};
	clientId: string;
	allowedBlockNames?: string[];
	onBlockInsert?: ( block: Block ) => void;
	onChange: (
		updatedValue: NavigationLinkUpdatedValue | CreatedPageLink
	) => void;
	onClose?: () => void;
	onRemove?: () => void;
	onCancel?: () => void;
	anchor?: HTMLElement | null;
}

export interface LinkUIToolsProps {
	addPageButtonRef: RefObject< HTMLButtonElement | null >;
	addBlockButtonRef: RefObject< HTMLButtonElement | null >;
	setAddingBlock: ( value: boolean ) => void;
	setAddingPage: ( value: boolean ) => void;
	canAddPage: boolean;
	canAddBlock: boolean;
}

export interface NavigationLinkEditContext extends NavigationColorContext {
	maxNestingLevel: number;
	showSubmenuIcon?: boolean;
}

export type NavigationLinkEditProps =
	BlockEditProps< NavigationLinkAttributes > & {
		context: NavigationLinkEditContext;
	};
