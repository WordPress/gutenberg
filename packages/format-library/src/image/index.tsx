import {
	Popover as WCPopover,
	Button as WCButton,
	TextareaControl as WCTextareaControl,
} from '@wordpress/components';
import { inlineImage } from '@wordpress/icons';
import { Link, Stack } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import { useState } from '@wordpress/element';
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
 * @return The value of the style attribute. Empty if there is no width, or
 *         the width is zero, as that would hide the image.
 */
function getStyleFromWidth( width?: string ): string {
	if ( ! width || parseFloat( width ) === 0 ) {
		return '';
	}

	return `width: ${ width };`;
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

	const width = getWidthFromStyle( style );
	const [ editedWidth, setEditedWidth ] = useState( width );
	const [ editedAlt, setEditedAlt ] = useState( alt );
	const hasChanged = editedWidth !== width || editedAlt !== alt;
	const popoverAnchor = useAnchor( {
		// eslint-disable-next-line react-hooks/refs
		editableContentElement: contentRef.current,
		settings: image,
	} );

	return (
		<WCPopover
			focusOnMount={ false }
			anchor={ popoverAnchor }
			className="block-editor-format-toolbar__image-popover"
		>
			<form
				className="block-editor-format-toolbar__image-container-content"
				onSubmit={ ( event ) => {
					event.preventDefault();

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
							style: getStyleFromWidth( editedWidth ),
							alt: editedAlt ?? '',
						},
					};

					onChange( {
						...value,
						replacements: newReplacements,
					} );
				} }
			>
				<Stack direction="column" gap="lg">
					<DimensionControl
						label={ __( 'Width' ) }
						value={ editedWidth }
						onChange={ setEditedWidth }
						dimensionSizes={ NO_DIMENSION_SIZES }
					/>
					<WCTextareaControl
						label={ __( 'Alternative text' ) }
						value={ editedAlt ?? '' }
						onChange={ ( newAlt ) => {
							setEditedAlt( newAlt );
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
					<Stack justify="right">
						<WCButton
							disabled={ ! hasChanged }
							accessibleWhenDisabled
							variant="primary"
							type="submit"
							size="compact"
						>
							{ __( 'Apply' ) }
						</WCButton>
					</Stack>
				</Stack>
			</form>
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
