import { __, _x } from '@wordpress/i18n';
import {
	Button as WCButton,
	Placeholder,
	__experimentalInputControl as WCInputControl,
} from '@wordpress/components';
import { BlockIcon } from '@wordpress/block-editor';
import { Link, Notice } from '@wordpress/ui';
import type { EmbedPlaceholderProps } from './types';

export default function EmbedPlaceholder( {
	icon,
	label,
	value,
	onSubmit,
	onChange,
	cannotEmbed,
	fallback,
	tryAgain,
}: EmbedPlaceholderProps ) {
	return (
		<Placeholder
			icon={ <BlockIcon icon={ icon } showColors /> }
			label={ label }
			className="wp-block-embed"
			instructions={ __(
				'Paste a link to the content you want to display on your site.'
			) }
		>
			<form onSubmit={ onSubmit }>
				<WCInputControl
					type="url"
					value={ value || '' }
					className="wp-block-embed__placeholder-input"
					label={ label }
					hideLabelFromVision
					placeholder={ __( 'Enter URL to embed here…' ) }
					onChange={ onChange }
				/>
				<WCButton __next40pxDefaultSize variant="primary" type="submit">
					{ _x( 'Embed', 'button label' ) }
				</WCButton>
			</form>
			<div className="wp-block-embed__learn-more">
				<Link
					openInNewTab
					href={ __(
						'https://wordpress.org/documentation/article/embeds/'
					) }
				>
					{ __( 'Learn more about embeds' ) }
				</Link>
			</div>
			{ cannotEmbed && (
				<Notice.Root
					intent="error"
					className="wp-block-embed__placeholder-notice"
				>
					<Notice.Description>
						{ __( 'Sorry, this content could not be embedded.' ) }
					</Notice.Description>
					<Notice.Actions>
						<Notice.ActionButton
							variant="outline"
							onClick={ tryAgain }
						>
							{ _x( 'Try again', 'button label' ) }
						</Notice.ActionButton>
						{ fallback && (
							<Notice.ActionButton
								variant="outline"
								onClick={ fallback }
							>
								{ _x( 'Convert to link', 'button label' ) }
							</Notice.ActionButton>
						) }
					</Notice.Actions>
				</Notice.Root>
			) }
		</Placeholder>
	);
}
