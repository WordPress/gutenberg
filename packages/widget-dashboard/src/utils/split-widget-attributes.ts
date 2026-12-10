import type { Field } from '@wordpress/dataviews';
import type { WidgetType } from '@wordpress/widget-primitives';
import type { WidgetAttributeValues } from '../types';

/**
 * Splits a widget type's attributes across the header surfaces by their
 * `relevance`: `'high'` fields render inline while they fit, `'medium'`
 * fields always sit in the dropdown, and the rest only show on the settings
 * surface, which holds the full schema.
 *
 * @param {WidgetType | undefined} widgetType The widget type.
 */
export function splitWidgetAttributes( widgetType?: WidgetType ): {
	inline: Field< WidgetAttributeValues >[];
	dropdown: Field< WidgetAttributeValues >[];
	hasSettingsOnly: boolean;
} {
	const attributes = widgetType?.attributes ?? [];
	const inline = attributes.filter(
		( attribute ) => attribute.relevance === 'high'
	);
	const dropdown = attributes.filter(
		( attribute ) => attribute.relevance === 'medium'
	);

	return {
		inline: inline as Field< WidgetAttributeValues >[],
		dropdown: dropdown as Field< WidgetAttributeValues >[],
		hasSettingsOnly: attributes.length > inline.length + dropdown.length,
	};
}
