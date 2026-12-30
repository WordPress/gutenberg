import clsx from 'clsx';
import { useInnerBlocksProps, useBlockProps } from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import { imageFillStyles } from './image-fill';
import {
	getMediaAspectRatioProps,
	isMediaAspectRatioAware as getIsMediaAspectRatioAware,
} from './aspect-ratio';
import { DEFAULT_MEDIA_SIZE_SLUG } from './constants';
import type { MediaTextAttributes } from './types';

const DEFAULT_MEDIA_WIDTH = 50;
const noop = () => undefined;

export default function save( {
	attributes,
}: BlockSaveProps< MediaTextAttributes > ) {
	const {
		isStackedOnMobile,
		mediaAlt,
		mediaPosition,
		mediaType,
		mediaUrl,
		mediaWidth,
		mediaId,
		verticalAlignment,
		imageFill,
		focalPoint,
		linkClass,
		href,
		linkTarget,
		rel,
	} = attributes;
	const mediaSizeSlug = attributes.mediaSizeSlug || DEFAULT_MEDIA_SIZE_SLUG;
	const newRel = ! rel ? undefined : rel;

	const dimensionsProps = getMediaAspectRatioProps( attributes );

	// An aspect ratio turns "Crop image to fill" off, as the two are mutually
	// exclusive.
	const isImageFill = !! imageFill && ! dimensionsProps.className;

	const imageClasses = clsx(
		{
			[ `wp-image-${ mediaId }` ]: mediaId && mediaType === 'image',
			[ `size-${ mediaSizeSlug }` ]: mediaId && mediaType === 'image',
		},
		! isImageFill && dimensionsProps.className
	);

	let mediaStyles = isImageFill
		? imageFillStyles( mediaUrl, focalPoint )
		: dimensionsProps.style;
	// The media is cropped whenever it is aspect ratio aware, as the ratio can
	// also come from Global Styles, so the focal point applies then too.
	const isMediaAspectRatioAware = getIsMediaAspectRatioAware( attributes );
	if ( ! isImageFill && isMediaAspectRatioAware && focalPoint ) {
		mediaStyles = {
			...dimensionsProps.style,
			...imageFillStyles( mediaUrl, focalPoint ),
		};
	}

	let image = mediaUrl ? (
		<img
			src={ mediaUrl }
			alt={ mediaAlt }
			className={ ( imageClasses || null ) as string | undefined }
			style={ mediaStyles }
		/>
	) : null;

	if ( href ) {
		image = (
			<a
				className={ linkClass }
				href={ href }
				target={ linkTarget }
				rel={ newRel }
			>
				{ image }
			</a>
		);
	}

	const mediaTypeRenders = {
		image: () => image,
		video: () => (
			<video
				controls
				src={ mediaUrl }
				className={ dimensionsProps.className }
				style={ dimensionsProps.style }
			/>
		),
	};
	const className = clsx( {
		'has-media-on-the-right': 'right' === mediaPosition,
		'is-stacked-on-mobile': isStackedOnMobile,
		[ `is-vertically-aligned-${ verticalAlignment }` ]: verticalAlignment,
		'is-image-fill-element': isImageFill,
	} );

	let gridTemplateColumns: string | undefined;
	if ( mediaWidth !== DEFAULT_MEDIA_WIDTH ) {
		gridTemplateColumns =
			'right' === mediaPosition
				? `auto ${ mediaWidth }%`
				: `${ mediaWidth }% auto`;
	}
	const style = {
		gridTemplateColumns,
	};

	// Only blocks saved with the aspect ratio support carry this class, so older
	// markup is left alone and its media keeps the default `object-fit`. A legacy
	// block that is given a ratio picks the class up too, so the ratio is never
	// applied without the `object-fit` that goes with it.
	const mediaClasses = clsx( 'wp-block-media-text__media', {
		'is-aspect-ratio-aware': isMediaAspectRatioAware,
	} );

	if ( 'right' === mediaPosition ) {
		return (
			<div { ...useBlockProps.save( { className, style } ) }>
				<div
					{ ...useInnerBlocksProps.save( {
						className: 'wp-block-media-text__content',
					} ) }
				/>
				<figure className={ mediaClasses }>
					{ ( mediaTypeRenders[ mediaType! ] || noop )() }
				</figure>
			</div>
		);
	}
	return (
		<div { ...useBlockProps.save( { className, style } ) }>
			<figure className={ mediaClasses }>
				{ ( mediaTypeRenders[ mediaType! ] || noop )() }
			</figure>
			<div
				{ ...useInnerBlocksProps.save( {
					className: 'wp-block-media-text__content',
				} ) }
			/>
		</div>
	);
}
