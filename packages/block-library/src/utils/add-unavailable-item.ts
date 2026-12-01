import { __, sprintf } from '@wordpress/i18n';

type SelectItem = {
	label: string;
	value: string;
	disabled?: boolean;
};

/**
 * Adds the block's saved value to the items of a select control as a disabled
 * item when the items don't include it, so the control shows the value the
 * block uses instead of another item.
 *
 * @param items      The items, or `undefined` while they load.
 * @param savedValue The value saved in the block's attributes.
 * @param savedLabel The saved value's name, when it's known. Defaults to the value.
 * @return The items, starting with the saved value when it's missing.
 */
export function addUnavailableItem(
	items: SelectItem[] | undefined,
	savedValue: string | undefined,
	savedLabel?: string
): SelectItem[] {
	if ( ! items ) {
		return [];
	}

	if ( ! savedValue || items.some( ( item ) => item.value === savedValue ) ) {
		return items;
	}

	return [
		{
			label: sprintf(
				/* translators: %s: The saved value's name or slug, such as a taxonomy, post type or image size. */
				__( '%s (unavailable)' ),
				savedLabel || savedValue
			),
			value: savedValue,
			disabled: true,
		},
		...items,
	];
}
