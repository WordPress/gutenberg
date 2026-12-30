import clsx from 'clsx';
import { __, sprintf } from '@wordpress/i18n';
import { getItemTitle } from '../../shared/title/get-item-title';
import type { PostWithFeaturedMedia } from './types';
import styles from './style.module.css';

/*
 * The featured image of a post, or a placeholder when it has none. The
 * editors style it by its `fields-controls__featured-image-*` class names,
 * which it keeps next to those of the CSS module.
 */
export default function FeaturedImageView( {
	item,
	config,
}: {
	item: PostWithFeaturedMedia;
	config?: { sizes?: string };
} ) {
	const media = item?._embedded?.[ 'wp:featuredmedia' ]?.[ 0 ];
	const url = media?.source_url;

	if ( ! url ) {
		return (
			<span
				className={ clsx(
					'fields-controls__featured-image-placeholder',
					styles.placeholder
				) }
			/>
		);
	}

	const sizes = media?.media_details?.sizes;
	return (
		<img
			className={ clsx(
				'fields-controls__featured-image-image',
				styles.image
			) }
			src={ url }
			alt={
				media?.alt_text ||
				sprintf(
					/* translators: %s: Title of the post. */
					__( 'Featured image for %s' ),
					getItemTitle( item )
				)
			}
			srcSet={
				sizes
					? Object.values( sizes )
							.map(
								( size ) =>
									`${ size.source_url } ${ size.width }w`
							)
							.join( ', ' )
					: undefined
			}
			sizes={ config?.sizes || '100vw' }
		/>
	);
}
