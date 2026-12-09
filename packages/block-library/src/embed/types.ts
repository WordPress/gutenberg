import type { FormEvent, ReactNode } from 'react';
import type {
	BlockEditProps,
	BlockTypeIcon,
	BlockVariation,
} from '@wordpress/blocks';

/**
 * Attributes of the embed block.
 */
export interface EmbedAttributes extends Record< string, unknown > {
	url?: string;
	caption?: string;
	type?: string;
	providerNameSlug?: string;
	allowResponsive?: boolean;
	responsive?: boolean;
	previewable?: boolean;
	className?: string;
	align?: string;
	style?: EmbedStyleAttribute;
}

/**
 * The parts of the embed block's `style` attribute the editor reads and writes.
 */
export interface EmbedStyleAttribute extends Record< string, unknown > {
	dimensions?: {
		width?: string;
		[ key: string ]: unknown;
	};
}

/**
 * An embed provider variation, which also declares the URL patterns it
 * matches.
 */
export interface EmbedVariation extends BlockVariation< EmbedAttributes > {
	/**
	 * The regular expressions matching the URLs the variation embeds.
	 */
	patterns?: RegExp[];
}

/**
 * An embed preview, as returned by the oEmbed proxy endpoint.
 */
export interface EmbedPreviewData {
	html?: string;
	type?: string;
	provider_name?: string;
	scripts?: string[];
	url?: string;
	thumbnail_url?: string;
	title?: string;
}

/**
 * Block props `createUpgradedEmbedBlock` reads, with the embed preview.
 */
export interface UpgradeableEmbedProps extends Partial<
	BlockEditProps< EmbedAttributes >
> {
	preview?: EmbedPreviewData;
}

/**
 * Props of the embed block's edit component.
 */
export type EmbedEditProps = BlockEditProps< EmbedAttributes > & {
	__unstableParentLayout?: {
		type?: string;
		default?: {
			type?: string;
		};
	};
};

/**
 * Props for `EmbedControls`.
 */
export interface EmbedControlsProps {
	blockSupportsResponsive?: boolean;
	showEditButton?: boolean;
	themeSupportsResponsive?: boolean;
	allowResponsive?: boolean;
	toggleResponsive: ( newAllowResponsive: boolean ) => void;
	switchBackToURLInput: () => void;
}

/**
 * Props for `EmbedPlaceholder`.
 */
export interface EmbedPlaceholderProps {
	icon?: BlockTypeIcon;
	label: string;
	value?: string;
	onSubmit: ( event?: FormEvent< HTMLFormElement > ) => void;
	onChange: ( value?: string ) => void;
	cannotEmbed?: boolean;
	fallback?: () => void;
	tryAgain: () => void;
}

/**
 * Props for `EmbedPreview`.
 */
export interface EmbedPreviewProps {
	preview: EmbedPreviewData;
	previewable?: boolean;
	url?: string;
	type?: string;
	isSelected?: boolean;
	className?: string;
	icon?: BlockTypeIcon;
	label: string;
}

/**
 * Props for `ResizableEmbed`.
 */
export interface ResizableEmbedProps {
	/**
	 * The embed preview to make resizable.
	 */
	children: ReactNode;
	/**
	 * Whether the embed can be resized. This shouldn't change on selection,
	 * as wrapping the preview remounts it, reloading the embed.
	 */
	isEnabled: boolean;
	/**
	 * Whether to show the resize handles.
	 */
	showHandles: boolean;
	/**
	 * Whether the embed is centered in its container, so it grows on both
	 * sides as it is resized.
	 */
	isCentered: boolean;
	/**
	 * The block's alignment.
	 */
	align?: string;
	/**
	 * The narrowest the embed can be resized to, in pixels.
	 */
	minWidth?: number;
	/**
	 * The widest the embed can be resized to, in pixels.
	 */
	maxWidth?: number;
	/**
	 * Called with the new width, in pixels, as the embed is resized.
	 */
	onResize: ( width: number ) => void;
	/**
	 * Called with the final width, in pixels, when resizing stops.
	 */
	onResizeStop: ( width: number ) => void;
}

/**
 * Props for `WpEmbedPreview`.
 */
export interface WpEmbedPreviewProps {
	html?: string;
}

/**
 * A message the WordPress embed template posts to resize its iframe.
 */
export interface WpEmbedMessage {
	secret?: string;
	message?: string;
	value?: number;
}
