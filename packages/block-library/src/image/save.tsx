import clsx from 'clsx';
import {
	RichText,
	useBlockProps,
	__experimentalGetElementClassName,
	__experimentalGetBorderClassesAndStyles as getBorderClassesAndStyles,
	__experimentalGetShadowClassesAndStyles as getShadowClassesAndStyles,
} from '@wordpress/block-editor';
import type { BlockSaveProps } from '@wordpress/blocks';
import type { CSSProperties } from 'react';
import { mediaPosition } from './utils';
import type { ImageAttributes } from './types';

export default function save( {
	attributes,
}: BlockSaveProps< ImageAttributes > ) {
	const {
		url,
		alt,
		caption,
		align,
		href,
		rel,
		linkClass,
		width,
		height,
		aspectRatio,
		scale,
		focalPoint,
		id,
		linkTarget,
		sizeSlug,
		title,
		isDecorative,
		metadata: { bindings = {} } = {},
	} = attributes;

	const newRel = ! rel ? undefined : rel;
	const borderProps = getBorderClassesAndStyles( attributes );
	const shadowProps = getShadowClassesAndStyles( attributes );

	const classes = clsx( {
		// All other align classes are handled by block supports.
		// `{ align: 'none' }` is unique to transforms for the image block.
		alignnone: 'none' === align,
		[ `size-${ sizeSlug }` ]: sizeSlug,
		'is-resized': width || height,
		'has-custom-border':
			!! borderProps.className ||
			( borderProps.style &&
				Object.keys( borderProps.style ).length > 0 ),
		[ `wp-block-image-animation-${ attributes.animation }` ]:
			attributes.animation && attributes.animation !== '',
	} );

	const imageClasses = clsx( borderProps.className, {
		[ `wp-image-${ id }` ]: !! id,
	} );

	const image = (
		<img
			src={ url }
			alt={ alt }
			className={ imageClasses || undefined }
			style={ ( () => {
				const style: CSSProperties = {
					...borderProps.style,
					...shadowProps.style,
					aspectRatio,
					objectFit: scale,
					objectPosition:
						focalPoint && scale
							? mediaPosition( focalPoint )
							: undefined,
				};
				// Only apply dimension styles when a width or height is provided.
				if ( width !== undefined || height !== undefined ) {
					// Only apply width when explicitly provided.
					if ( width === 'auto' ) {
						style.width = 'auto';
					} else if ( width !== undefined && width !== null ) {
						style.width =
							typeof width === 'number' ? `${ width }px` : width;
					}
					// Force height to auto when unspecified to prevent
					// theme CSS from squishing the image.
					if (
						height === 'auto' ||
						height === undefined ||
						height === null
					) {
						style.height = 'auto';
					} else {
						style.height =
							typeof height === 'number'
								? `${ height }px`
								: height;
					}
				}
				return style;
			} )() }
			title={ title }
			role={ isDecorative ? 'none' : undefined }
		/>
	);

	const displayCaption =
		! RichText.isEmpty( caption ) ||
		bindings.caption ||
		bindings?.__default?.source === 'core/pattern-overrides';

	const figure = (
		<>
			{ href ? (
				<a
					className={ linkClass }
					href={ href }
					target={ linkTarget }
					rel={ newRel }
				>
					{ image }
				</a>
			) : (
				image
			) }
			{ displayCaption && (
				<RichText.Content
					className={ __experimentalGetElementClassName( 'caption' ) }
					tagName="figcaption"
					value={ caption }
				/>
			) }
		</>
	);

	return (
		<figure { ...useBlockProps.save( { className: classes } ) }>
			{ figure }
		</figure>
	);
}
