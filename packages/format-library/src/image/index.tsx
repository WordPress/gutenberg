import {
	Popover as WCPopover,
	TextareaControl as WCTextareaControl,
} from '@wordpress/components';
import { inlineImage } from '@wordpress/icons';
import { Link, Stack } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import { useLayoutEffect, useMemo, useRef } from '@wordpress/element';
import { insertObject, useAnchor } from '@wordpress/rich-text';
import type { RichTextValue } from '@wordpress/rich-text';
import {
	DimensionControl,
	MediaUpload,
	RichTextToolbarButton,
	MediaUploadCheck,
} from '@wordpress/block-editor';
import type { FormatEditProps } from '../types';

/**
 * The attributes the `core/image` format registers.
 */
interface ImageFormatAttributes {
	className?: string;
	style?: string;
	url?: string;
	alt?: string;
}

interface InlineImageUIProps {
	value: RichTextValue;
	onChange: ( value: RichTextValue ) => void;
	activeObjectAttributes: ImageFormatAttributes;
	contentRef: React.RefObject< HTMLElement >;
}

const ALLOWED_MEDIA_TYPES = [ 'image' ];

const name = 'core/image';
const title = __( 'Inline image' );

/**
 * Extracts the image ID from the className attribute.
 *
 * @param activeObjectAttributes The attributes of the active object.
 * @return The extracted image ID or undefined if not found.
 */
function getCurrentImageId(
	activeObjectAttributes: ImageFormatAttributes
): number | undefined {
	if ( ! activeObjectAttributes.className ) {
		return undefined;
	}

	const [ , id ] =
		activeObjectAttributes.className.match( /wp-image-(\d+)/ ) ?? [];

	return id ? parseInt( id, 10 ) : undefined;
}

// The width control only offers units for now, so it gets no presets.
const NO_DIMENSION_SIZES = {};

/**
 * Reads the width from an inline style string.
 *
 * @param style The value of the style attribute.
 * @return The width, or undefined if the style doesn't set one.
 */
function getWidthFromStyle( style?: string ): string | undefined {
	const width = style
		?.match( /(?:^|;)\s*width\s*:\s*([^;]+)/i )?.[ 1 ]
		.trim();

	return width || undefined;
}

/**
 * Builds the inline style string for a width.
 *
 * @param width The width, e.g. `150px`.
 * @return The value of the style attribute. Empty if there is no width.
 */
function getStyleFromWidth( width?: string ): string {
	return width ? `width: ${ width };` : '';
}

type Anchor = ReturnType< typeof useAnchor >;

/**
 * Wraps an anchor so that a popover can hold its position while the anchor
 * moves or changes size.
 *
 * While held, the anchor reports where it was when the hold started. The
 * position is kept relative to the editable content, so the popover still
 * follows scrolling.
 *
 * @param anchor                 The anchor to wrap.
 * @param editableContentElement The element containing the editable content.
 * @return The wrapped anchor, and functions to hold and release it.
 */
function useHoldableAnchor(
	anchor: Anchor,
	editableContentElement: HTMLElement | null
) {
	const anchorRef = useRef( anchor );
	useLayoutEffect( () => {
		anchorRef.current = anchor;
	}, [ anchor ] );

	// The held rectangle, positioned relative to the editable content.
	const heldRectRef = useRef< DOMRect | null >( null );

	return useMemo( () => {
		if ( ! editableContentElement ) {
			return { anchor: undefined, hold() {}, release() {} };
		}

		const getRect = () =>
			anchorRef.current?.getBoundingClientRect() ??
			editableContentElement.getBoundingClientRect();

		return {
			anchor: {
				contextElement: editableContentElement,
				getBoundingClientRect() {
					const heldRect = heldRectRef.current;
					if ( ! heldRect ) {
						return getRect();
					}
					const contentRect =
						editableContentElement.getBoundingClientRect();
					return new window.DOMRect(
						contentRect.x + heldRect.x,
						contentRect.y + heldRect.y,
						heldRect.width,
						heldRect.height
					);
				},
			},
			hold() {
				if ( heldRectRef.current ) {
					return;
				}
				const rect = getRect();
				const contentRect =
					editableContentElement.getBoundingClientRect();
				heldRectRef.current = new window.DOMRect(
					rect.x - contentRect.x,
					rect.y - contentRect.y,
					rect.width,
					rect.height
				);
			},
			release() {
				heldRectRef.current = null;
			},
		};
	}, [ editableContentElement ] );
}

export const image = {
	name,
	title,
	keywords: [ __( 'photo' ), __( 'media' ) ],
	object: true,
	tagName: 'img',
	className: null,
	attributes: {
		className: 'class',
		style: 'style',
		url: 'src',
		alt: 'alt',
	},
	edit: Edit,
};

function InlineUI( {
	value,
	onChange,
	activeObjectAttributes,
	contentRef,
}: InlineImageUIProps ) {
	const style = activeObjectAttributes.style;
	const alt = activeObjectAttributes.alt;

	// eslint-disable-next-line react-hooks/refs
	const editableContentElement = contentRef.current;
	const imageAnchor = useAnchor( {
		editableContentElement,
		settings: image,
	} );
	// The image changes size as its width is edited. Hold the popover in
	// place while it has focus, so the controls don't move while in use.
	const {
		anchor: popoverAnchor,
		hold,
		release,
	} = useHoldableAnchor( imageAnchor, editableContentElement );

	const updateAttributes = (
		newAttributes: Partial< ImageFormatAttributes >
	) => {
		if ( value.start === undefined ) {
			return;
		}

		const newReplacements = value.replacements.slice();

		newReplacements[ value.start ] = {
			// Keep attributes the format doesn't register, like `loading`.
			...value.replacements[ value.start ],
			type: name,
			attributes: {
				...activeObjectAttributes,
				...newAttributes,
			},
		};

		onChange( {
			...value,
			replacements: newReplacements,
		} );
	};

	return (
		<WCPopover
			focusOnMount={ false }
			anchor={ popoverAnchor }
			// The top of the image stays in place as the image grows.
			placement="top-start"
			className="block-editor-format-toolbar__image-popover"
		>
			<div
				className="block-editor-format-toolbar__image-container-content"
				onFocus={ hold }
				onBlur={ ( event ) => {
					if (
						! event.currentTarget.contains( event.relatedTarget )
					) {
						release();
					}
				} }
			>
				<Stack direction="column" gap="lg">
					<DimensionControl
						label={ __( 'Width' ) }
						value={ getWidthFromStyle( style ) }
						onChange={ ( newWidth ) => {
							// Skip a zero width, as that would hide the image.
							if ( newWidth && parseFloat( newWidth ) === 0 ) {
								return;
							}
							updateAttributes( {
								style: getStyleFromWidth( newWidth ),
							} );
						} }
						dimensionSizes={ NO_DIMENSION_SIZES }
					/>
					<WCTextareaControl
						label={ __( 'Alternative text' ) }
						value={ alt ?? '' }
						onChange={ ( newAlt ) => {
							updateAttributes( { alt: newAlt } );
						} }
						help={
							<>
								<Link
									openInNewTab
									href={
										// translators: Localized tutorial, if one exists. W3C Web Accessibility Initiative link has list of existing translations.
										__(
											'https://www.w3.org/WAI/tutorials/images/decision-tree/'
										)
									}
								>
									{ __(
										'Describe the purpose of the image.'
									) }
								</Link>
								<br />
								{ __( 'Leave empty if decorative.' ) }
							</>
						}
					/>
				</Stack>
			</div>
		</WCPopover>
	);
}

function Edit( {
	value,
	onChange,
	onFocus,
	isObjectActive,
	activeObjectAttributes,
	contentRef,
}: FormatEditProps ) {
	return (
		<MediaUploadCheck>
			<MediaUpload
				allowedTypes={ ALLOWED_MEDIA_TYPES }
				value={ getCurrentImageId( activeObjectAttributes ) }
				onSelect={ ( {
					id,
					url,
					alt,
					width: imgWidth,
				}: {
					id: number;
					url: string;
					alt: string;
					width: number;
				} ) => {
					const newImage = {
						type: name,
						attributes: {
							className: `wp-image-${ id }`,
							style: `width: ${ Math.min( imgWidth, 150 ) }px;`,
							url,
							alt,
						},
					};

					let newValue: RichTextValue;
					// Swap the image in place, so its formats, like a link, stay.
					if ( isObjectActive && value.start !== undefined ) {
						const replacements = value.replacements.slice();
						replacements[ value.start ] = newImage;
						newValue = {
							...value,
							replacements,
							start: value.end,
							end: value.end,
						};
					} else {
						newValue = insertObject( value, newImage );
					}

					onChange( newValue );
					onFocus();
				} }
				render={ ( { open }: { open: () => void } ) => (
					<RichTextToolbarButton
						name="image"
						icon={ inlineImage }
						title={ isObjectActive ? __( 'Replace image' ) : title }
						onClick={ open }
						isActive={ isObjectActive }
					/>
				) }
			/>
			{ isObjectActive && (
				<InlineUI
					value={ value }
					onChange={ onChange }
					activeObjectAttributes={ activeObjectAttributes }
					contentRef={ contentRef }
				/>
			) }
		</MediaUploadCheck>
	);
}
