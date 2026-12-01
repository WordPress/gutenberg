import { useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as blockEditorStore } from '../store';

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
export function useImageSizeItems(
	options: ImageSizeItem[],
	value: string | undefined
): ImageSizeItem[] {
	const imageSizes = useSelect(
		( select ) =>
			select( blockEditorStore ).getSettings().imageSizes as
				{ name: string; slug: string }[] | undefined,
		[]
	);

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
				/* translators: %s: The name or slug of an image size. */
				__( '%s (unavailable)' ),
				imageSizes?.find( ( { slug } ) => slug === value )?.name ||
					value
			),
			value,
			disabled: true,
		},
		...options,
	];
}
