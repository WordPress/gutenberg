import { useId } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

/**
 * Whether a link opens in a new tab. An explicit `target` wins over
 * `openInNewTab`: `"_blank"` always opens a new tab, and an empty target and
 * the keywords for an existing browsing context never do. A named target
 * opens a new tab only when no browsing context has that name yet, so
 * `openInNewTab` decides.
 *
 * It does not check for a `<base target>`. In the HTML specification it does
 * not affect an empty target, but Chromium applies it there.
 */
export function getOpensInNewTab(
	target: string | undefined,
	openInNewTab: boolean
) {
	if ( /^_blank$/i.test( target ?? '' ) ) {
		return true;
	}
	if ( target === '' || /^_(self|parent|top)$/i.test( target ?? '' ) ) {
		return false;
	}
	return openInNewTab;
}

/**
 * Whether the link's own content does not name it, so the new-tab notice
 * in that content is lost. A blank naming prop names nothing.
 */
export function hasExplicitName( {
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
}: {
	'aria-label'?: string;
	'aria-labelledby'?: string;
} ) {
	return !! ( ariaLabel?.trim() || ariaLabelledBy?.trim() );
}

/**
 * The description of a link whose explicit name replaces the new-tab
 * notice. While `isDescribed` is true, render the returned `notice` inside
 * the link and hide its visual indicator from assistive technology, so a name
 * that includes the link's content does not repeat the notice.
 *
 * It works from the props of the component. It does not see the props of a
 * `render` element, or check that the ids in `aria-describedby` exist.
 */
export function useNewTabDescription( {
	isDescribed,
	'aria-describedby': ariaDescribedBy,
	'aria-description': ariaDescription,
	title,
}: {
	isDescribed: boolean;
	/**
	 * The description that the link has without the notice.
	 */
	'aria-describedby'?: string;
	'aria-description'?: string;
	title?: string;
} ) {
	const id = useId();

	if ( ! isDescribed ) {
		return { 'aria-describedby': ariaDescribedBy, notice: null };
	}

	// `aria-describedby` takes precedence over `aria-description` and
	// `title`, so the notice carries the description they would give. A
	// present `aria-description`, even an empty one, replaces `title`.
	const fallbackDescription = ariaDescribedBy?.trim()
		? undefined
		: ( ariaDescription ?? title )?.trim();

	return {
		'aria-describedby': [ ariaDescribedBy, id ]
			.filter( Boolean )
			.join( ' ' ),
		notice: (
			// Hidden, so that it is read only as the description that
			// references it.
			<span id={ id } hidden>
				{ fallbackDescription && `${ fallbackDescription } ` }
				{
					/* translators: accessibility text */
					__( '(opens in a new tab)' )
				}
			</span>
		),
	};
}
