import { __, _x } from '@wordpress/i18n';
import {
	Button as WCButton,
	__experimentalInputControl as WCInputControl,
} from '@wordpress/components';
import {
	BlockIcon,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { Link, Stack } from '@wordpress/ui';
import type { EmbedPlaceholderProps } from './types';
import { unlock } from '../lock-unlock';

const { Placeholder } = unlock( blockEditorPrivateApis );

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
				<Stack
					direction="column"
					gap="md"
					className="components-placeholder__error"
				>
					<div className="components-placeholder__instructions">
						{ __( 'Sorry, this content could not be embedded.' ) }
					</div>
					<Stack direction="row" gap="md" justify="flex-start">
						<WCButton
							__next40pxDefaultSize
							variant="secondary"
							onClick={ tryAgain }
						>
							{ _x( 'Try again', 'button label' ) }
						</WCButton>
						{ fallback && (
							<WCButton
								__next40pxDefaultSize
								variant="secondary"
								onClick={ fallback }
							>
								{ _x( 'Convert to link', 'button label' ) }
							</WCButton>
						) }
					</Stack>
				</Stack>
			) }
		</Placeholder>
	);
}
