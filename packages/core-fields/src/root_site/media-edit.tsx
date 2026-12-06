import { lazy, Suspense } from '@wordpress/element';
import type { DataFormControlProps } from '@wordpress/dataviews';
import type { SiteSettings } from './types';

// Reads `wp.mediaUtils` when it loads, so it is loaded only once the control shows.
const MediaEditControl = lazy( () => import( './media-edit-control' ) );

/**
 * The media control of `@wordpress/media-utils`, for the site icon and logo.
 */
export default function MediaEdit(
	props: DataFormControlProps< SiteSettings >
) {
	return (
		<Suspense fallback={ null }>
			<MediaEditControl { ...props } />
		</Suspense>
	);
}
