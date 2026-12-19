import { isValidImageCaptionPosition } from '../utils/image-caption-position';
import { MAX_COLUMNS } from './constants';
import type {
	GalleryStyle,
	GalleryViewportStyle,
	GetUpdatedGalleryStyleOptions,
} from './types';

function isObject( value: unknown ): value is Record< string, unknown > {
	return !! value && typeof value === 'object' && ! Array.isArray( value );
}

export function isValidGalleryColumns( value: unknown ): value is number {
	return (
		Number.isInteger( value ) &&
		( value as number ) >= 1 &&
		( value as number ) <= MAX_COLUMNS
	);
}

/*
 * Aspect ratios are interpolated into a generated stylesheet instead of being
 * set as an inline style, so only the numeric forms produced by aspect ratio
 * presets (and `auto`) are accepted. A value from saved content that isn't one
 * of those is ignored rather than emitted, so it can't close the rule early and
 * inject declarations of its own. The frontend applies the same restriction in
 * `block_core_gallery_is_valid_aspect_ratio()`.
 */
const ASPECT_RATIO_PATTERN = /^(auto|\d+(\.\d+)?(\s*\/\s*\d+(\.\d+)?)?)$/;

/**
 * Returns whether a value can be used as a Gallery aspect ratio.
 *
 * @param value Value to check.
 * @return Whether the value is a valid aspect ratio.
 */
export function isValidGalleryAspectRatio( value: unknown ): value is string {
	return (
		typeof value === 'string' && ASPECT_RATIO_PATTERN.test( value.trim() )
	);
}

/**
 * Returns Gallery styles for a viewport.
 *
 * @param style    Gallery block style attribute.
 * @param viewport Viewport state.
 * @return Gallery viewport styles, or an empty object when unavailable.
 */
export function getViewportGalleryStyle(
	style: unknown,
	viewport: string
): GalleryViewportStyle {
	if ( ! isObject( style ) || ! isObject( style[ viewport ] ) ) {
		return {};
	}

	return style[ viewport ] as GalleryViewportStyle;
}

function cleanObject(
	value: Record< string, unknown >
): Record< string, unknown > | undefined {
	if ( ! isObject( value ) ) {
		return value;
	}

	const entries = Object.entries( value ).filter(
		( [ , entryValue ] ) => entryValue !== undefined
	);
	return entries.length ? Object.fromEntries( entries ) : undefined;
}

/**
 * Updates Gallery layout settings for a viewport without changing base values.
 *
 * @param options              Options.
 * @param options.style        Gallery block style attribute.
 * @param options.viewport     Selected viewport state.
 * @param options.baseSettings Gallery base layout settings.
 * @param options.settings     Gallery layout settings to update.
 * @return Updated Gallery style attribute.
 */
export function getUpdatedGalleryStyle( {
	style,
	viewport,
	baseSettings,
	settings,
}: GetUpdatedGalleryStyleOptions ): GalleryStyle | undefined {
	const currentStyle = isObject( style ) ? style : {};
	const nextViewportStyle = {
		...getViewportGalleryStyle( currentStyle, viewport ),
	};

	Object.entries( settings ).forEach( ( [ key, value ] ) => {
		/* Columns is an exception to deletion of duplicate styles because
		 * we need to be able to override the legacy responsive styles that
		 * default to 2 columns under 600px.
		 */
		if (
			value === undefined ||
			( key !== 'columns' && value === baseSettings[ key ] )
		) {
			delete nextViewportStyle[ key ];
		} else {
			nextViewportStyle[ key ] = value;
		}
	} );

	const cleanedViewportStyle = cleanObject( nextViewportStyle );
	const nextStyle = { ...currentStyle };
	if ( cleanedViewportStyle ) {
		nextStyle[ viewport ] = cleanedViewportStyle;
	} else {
		delete nextStyle[ viewport ];
	}

	return cleanObject( nextStyle );
}

function getGallerySelector( selector: string ): string {
	return `${ selector }.wp-block-gallery.has-nested-images`;
}

function getFlexGallerySelector( selector: string ): string {
	return `${ getGallerySelector( selector ) }:where(.is-layout-flex)`;
}

function getImageSelector( selector: string ): string {
	return `${ getFlexGallerySelector(
		selector
	) } figure.wp-block-image:not(#individual-image)`;
}

function getColumnsCSS( selector: string, columns: number ): string {
	// Match the fallback used by the Gallery's existing column-width CSS and
	// server-rendered responsive styles when the gap custom property is unavailable.
	const width =
		columns === 1
			? '100%'
			: `calc((100% - (var(--wp--style--unstable-gallery-gap, 16px) * ${
					columns - 1
				})) / ${ columns })`;

	return `${ getImageSelector( selector ) }{width:${ width } !important;}`;
}

function getImageCropCSS( selector: string, imageCrop: boolean ): string {
	const imageSelector = getImageSelector( selector );
	const wrapperSelector = `${ imageSelector } > div:not(.components-drop-zone)`;
	const linkSelector = `${ imageSelector } > a`;
	const mediaSelector = `${ imageSelector } a,${ imageSelector } img`;

	if ( imageCrop ) {
		return `${ imageSelector }{align-self:inherit !important;margin-bottom:0 !important;}${ wrapperSelector },${ linkSelector }{display:flex !important;}${ mediaSelector }{width:100% !important;flex:var(--wp--gallery-image-crop-flex, 1 0 0%) !important;height:var(--wp--gallery-image-crop-height, 100%) !important;object-fit:cover !important;}`;
	}

	return `${ imageSelector }{align-self:auto !important;margin-top:0 !important;margin-bottom:auto !important;}${ wrapperSelector }{display:block !important;}${ linkSelector }{display:inline-block !important;}${ mediaSelector }{width:auto !important;flex:0 1 auto !important;height:auto !important;object-fit:fill !important;}`;
}

function getFillLastRowCSS( selector: string, fillLastRow: boolean ): string {
	return `${ getImageSelector( selector ) }{flex-grow:${
		fillLastRow ? 1 : 0
	} !important;}`;
}

/**
 * Returns the Gallery's base CSS for keeping images in an incomplete last row
 * at their column width, rather than stretching them to fill the row.
 *
 * @param selector Gallery block selector.
 * @return CSS for the base Fill last row setting.
 */
export function getBaseFillLastRowCSS( selector: string ): string {
	return `${ getImageSelector( selector ) }{flex-grow:0;}`;
}

function getAspectRatioCSS( selector: string, aspectRatio: string ): string {
	const imageSelector = `${ getGallerySelector(
		selector
	) } figure.wp-block-image:not(#individual-image) img`;
	const ratio = aspectRatio.trim();

	if ( ratio === 'auto' ) {
		/*
		 * We need an explicit value here to cancel out the base aspect ratio. `auto` — and
		 * `initial`, `unset` and `revert`, which all compute to it — would
		 * override the `width`/`height` presentational hint that gives a
		 * lazy-loaded image its placeholder ratio, collapsing the image to zero
		 * height until it loads.
		 * `revert-layer` drops the declaration instead, so the image falls back
		 * to that hint while loading, to its natural ratio once loaded, and to
		 * any ratio a theme set in a lower cascade layer. `object-fit` is left
		 * as the base set it, so a cropped Gallery still crops.
		 */
		return `${ imageSelector }{aspect-ratio:revert-layer !important;}`;
	}

	return `${ imageSelector }{aspect-ratio:${ ratio } !important;object-fit:cover !important;}`;
}

/**
 * Generates Gallery-specific responsive CSS.
 *
 * @param selector     Gallery block selector.
 * @param style        Gallery block style attribute.
 * @param mediaQueries Map of viewport keys to media queries.
 * @return Responsive Gallery CSS.
 */
export function getGalleryResponsiveCSS(
	selector: string,
	style: GalleryStyle | undefined,
	mediaQueries: Record< string, unknown >
): string {
	if ( ! isObject( mediaQueries ) ) {
		return '';
	}

	return Object.entries( mediaQueries )
		.map( ( [ viewport, mediaQuery ] ) => {
			if ( typeof mediaQuery !== 'string' ) {
				return '';
			}

			const viewportStyle = getViewportGalleryStyle( style, viewport );
			let css = '';

			if ( isValidGalleryColumns( viewportStyle.columns ) ) {
				css += getColumnsCSS( selector, viewportStyle.columns );
			}

			if ( typeof viewportStyle.fillLastRow === 'boolean' ) {
				css += getFillLastRowCSS( selector, viewportStyle.fillLastRow );
			}

			if ( typeof viewportStyle.imageCrop === 'boolean' ) {
				css += getImageCropCSS( selector, viewportStyle.imageCrop );
			}

			if ( isValidGalleryAspectRatio( viewportStyle.aspectRatio ) ) {
				css += getAspectRatioCSS( selector, viewportStyle.aspectRatio );
			}

			if (
				isValidImageCaptionPosition( viewportStyle.captionPosition )
			) {
				// Viewport rules override the inline desktop position.
				css += `${ getGallerySelector( selector ) }{--wp--gallery-caption-position:${ viewportStyle.captionPosition } !important;}`;
			}

			return css ? `${ mediaQuery }{${ css }}` : '';
		} )
		.join( '' );
}
