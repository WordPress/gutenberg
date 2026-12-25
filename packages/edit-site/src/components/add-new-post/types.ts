import type { TemplateItem } from '@wordpress/blocks';
import type { Post, Type } from '@wordpress/core-data';

export interface AddNewPostModalProps {
	postType: string;
	onSave: ( post: Post ) => void;
	onClose: () => void;
}

/**
 * The post types endpoint returns `template`, which the `Type` entity type
 * does not declare.
 */
export type PostTypeWithTemplate = Type & { template?: TemplateItem[] };
