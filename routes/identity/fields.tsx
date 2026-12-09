import { privateApis as mediaUtilsPrivateApis } from '@wordpress/media-utils';
import { loadEditorAssets } from '@wordpress/lazy-editor';
import { useEffect, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { inertValue } from '@wordpress/react-inert-value';
import { __ } from '@wordpress/i18n';
import type { Field } from '@wordpress/dataviews';
import { unlock } from '@wordpress/routes-lock-unlock';

export type SiteSettings = {
	title?: string;
	description?: string;
	site_logo?: number;
	site_icon?: number;
	show_on_front?: string;
	page_on_front?: number;
	page_for_posts?: number;
	posts_per_page?: number;
	blog_public?: number;
	language?: string;
	timezone?: string;
	gmt_offset?: number | string;
	date_format?: string;
	time_format?: string;
};

const { MediaEdit } = unlock( mediaUtilsPrivateApis );

/*
 * The media fields open the WordPress media modal, which needs the media
 * assets (`wp.media` and friends) that the editor canvas loads lazily. This
 * screen mounts a preview canvas, so they normally arrive moments after the
 * screen does — but a fast click would still beat them and crash the route.
 * Gate the field's edit component on the shared editor assets.
 *
 * A stopgap owned by the route, like the identical wrapper in
 * `routes/post-list`: ultimately a field should be able to declare this kind
 * of asset dependency itself; once that exists, remove this wrapper.
 */
function MediaEditWithEditorAssets( props: any ) {
	const [ isReady, setIsReady ] = useState(
		() => !! ( window as any ).wp?.media
	);
	useEffect( () => {
		if ( ! isReady ) {
			loadEditorAssets().then( () => setIsReady( true ) );
		}
	}, [ isReady ] );

	// Render the field right away — only opening the modal needs the
	// assets — and keep it inert until they have loaded.
	return (
		<div
			aria-busy={ ! isReady || undefined }
			style={ ! isReady ? { opacity: 0.6 } : undefined }
			inert={ inertValue( ! isReady ) }
		>
			<MediaEdit { ...props } />
		</div>
	);
}

export const fields: Field< SiteSettings >[] = [
	{
		id: 'title',
		type: 'text',
		label: __( 'Site Title' ),
		description: __(
			"Displays in your site's layout via the Site Title block."
		),
		getValue: ( { item } ) => decodeEntities( item.title ?? '' ),
	},
	{
		id: 'description',
		type: 'text',
		label: __( 'Site Tagline' ),
		description: __(
			"In a few words, explain what this site is about. Displays in your site's layout via the Site Tagline block."
		),
		getValue: ( { item } ) => decodeEntities( item.description ?? '' ),
	},
	{
		id: 'site_logo',
		type: 'media',
		label: __( 'Site Logo' ),
		description: __(
			"Displays in your site's layout via the Site Logo block."
		),
		placeholder: __( 'Choose logo' ),
		Edit: MediaEditWithEditorAssets,
		setValue: ( { value } ) => ( {
			site_logo: value ?? 0,
		} ),
	},
	{
		id: 'site_icon',
		type: 'media',
		label: __( 'Site Icon' ),
		description: __(
			'Shown in browser tabs, bookmarks, and mobile apps. It should be square and at least 512 by 512 pixels.'
		),
		placeholder: __( 'Choose icon' ),
		Edit: MediaEditWithEditorAssets,
		setValue: ( { value } ) => ( {
			site_icon: value ?? 0,
		} ),
	},
];
