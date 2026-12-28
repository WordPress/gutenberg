import { __, sprintf } from '@wordpress/i18n';

type ImageSizeItem = {
	label: string;
	value: string;
	disabled?: boolean;
};

/**
 * Adds the saved image size to the size options as a disabled item when the
 * options don't include it, such as a size the image doesn't have, so the
 * control shows the size the block uses instead of another one.
 *
 * @param options The image sizes to choose from.
 * @param value   The saved image size slug.
 * @return The options, starting with the saved size when it's missing.
 */
export function addUnavailableImageSize(
	options: ImageSizeItem[],
	value: string | undefined
): ImageSizeItem[] {
	// Without options there's nothing to compare, e.g. while the image loads.
	if (
		! value ||
		! options.length ||
		options.some( ( item ) => item.value === value )
	) {
		return options;
	}

	return [
		{
			label: sprintf(
				/* translators: %s: The slug of an image size, such as `large`. */
				__( '%s (unavailable)' ),
				value
			),
			value,
			disabled: true,
		},
		...options,
	];
}
