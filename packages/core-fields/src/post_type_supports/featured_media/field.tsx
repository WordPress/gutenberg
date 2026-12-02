import { lazy, Suspense } from '@wordpress/element';
import type { FieldsScriptParts } from '../../types';
import FeaturedImageView from './view';
import type { PostWithFeaturedMedia } from './types';

// Reads `wp.mediaUtils` when it loads, so it is loaded only once the control shows.
const FeaturedImageEdit = lazy( () => import( './edit' ) );

/**
 * The JavaScript parts of the featured image field; its data is in
 * `field.php`.
 */
export const fieldExtensions: FieldsScriptParts< PostWithFeaturedMedia >[ string ] =
	{
		Edit: ( props ) => (
			<Suspense fallback={ null }>
				<FeaturedImageEdit { ...props } />
			</Suspense>
		),
		render: FeaturedImageView,
		// A post without a featured image stores `0`, not an empty value.
		setValue: ( { value } ) => ( {
			featured_media: ( value as number | undefined ) ?? 0,
		} ),
	};
