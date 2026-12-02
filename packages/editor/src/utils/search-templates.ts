import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import { unlock } from '../lock-unlock';

const { searchItems } = unlock( blockEditorPrivateApis );

interface TemplateItem {
	title?: string;
}

/**
 * Filters a template list given a search term.
 *
 * @param templates   Item list
 * @param searchValue Search input.
 *
 * @return Filtered template list.
 */
export function searchTemplates< T extends TemplateItem >(
	templates: T[] = [],
	searchValue: string = ''
): T[] {
	return searchItems( templates, searchValue, {
		fields: [ { get: ( template: T ) => template.title } ],
	} );
}
