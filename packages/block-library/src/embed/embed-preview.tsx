import clsx from 'clsx';
import { __, sprintf } from '@wordpress/i18n';
import { SandBox } from '@wordpress/components';
import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import { Notice } from '@wordpress/ui';
import { useState } from '@wordpress/element';
import { getAuthority } from '@wordpress/url';
import { getPhotoHtml } from './util';
import WpEmbedPreview from './wp-embed-preview';
import type { EmbedPreviewProps } from './types';
import { unlock } from '../lock-unlock';

const { getBlockIconElement } = unlock( blockEditorPrivateApis );

export default function EmbedPreview( {
	preview,
	previewable,
	url,
	type,
	isSelected,
	className,
	icon,
	label,
}: EmbedPreviewProps ) {
	const [ interactive, setInteractive ] = useState( false );

	if ( ! isSelected && interactive ) {
		// We only want to change this when the block is not selected, because changing it when
		// the block becomes selected makes the overlap disappear too early. Hiding the overlay
		// happens on mouseup when the overlay is clicked.
		setInteractive( false );
	}

	const hideOverlay = () => {
		// This is called onMouseUp on the overlay. We can't respond to the `isSelected` prop
		// changing, because that happens on mouse down, and the overlay immediately disappears,
		// and the mouse event can end up in the preview content. We can't use onClick on
		// the overlay to hide it either, because then the editor misses the mouseup event, and
		// thinks we're multi-selecting blocks.
		setInteractive( true );
	};

	const { scripts } = preview;

	const html = 'photo' === type ? getPhotoHtml( preview ) : preview.html;
	// The preview renders for a submitted URL. Without one, or without an
	// authority, the message reads "undefined", as it did before.
	const embedSourceUrl = getAuthority( url as string ) as string;
	const iframeTitle = sprintf(
		// translators: %s: host providing embed content e.g: www.youtube.com
		__( 'Embedded content from %s' ),
		embedSourceUrl
	);
	const sandboxClassnames = clsx(
		type,
		className,
		'wp-block-embed__wrapper'
	);

	// Disabled because the overlay div doesn't actually have a role or functionality
	// as far as the user is concerned. We're just catching the first click so that
	// the block can be selected without interacting with the embed preview that the overlay covers.
	/* eslint-disable jsx-a11y/no-static-element-interactions */
	const embedWrapper =
		'wp-embed' === type ? (
			<WpEmbedPreview html={ html } />
		) : (
			<div className="wp-block-embed__wrapper">
				<SandBox
					allowSameOrigin
					html={ html }
					scripts={ scripts }
					title={ iframeTitle }
					type={ sandboxClassnames }
					onFocus={ hideOverlay }
				/>
				{ ! interactive && (
					<div
						className="block-library-embed__interactive-overlay"
						onMouseUp={ hideOverlay }
					/>
				) }
			</div>
		);
	/* eslint-enable jsx-a11y/no-static-element-interactions */

	return (
		<>
			{ previewable ? (
				embedWrapper
			) : (
				<Notice.Root
					intent="info"
					icon={ getBlockIconElement( icon ) }
					className="wp-block-embed__preview-notice"
				>
					<Notice.Title>{ label }</Notice.Title>
					<Notice.Description>
						{ sprintf(
							/* translators: %s: host providing embed content e.g: www.youtube.com */
							__(
								"Embedded content from %s can't be previewed in the editor."
							),
							embedSourceUrl
						) }
					</Notice.Description>
					<Notice.Actions>
						<Notice.ActionLink href={ url }>
							{ url }
						</Notice.ActionLink>
					</Notice.Actions>
				</Notice.Root>
			) }
		</>
	);
}
