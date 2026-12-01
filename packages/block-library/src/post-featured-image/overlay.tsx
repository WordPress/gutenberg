import type { ComponentType } from 'react';
import clsx from 'clsx';
import {
	withColors,
	__experimentalUseGradient,
	__experimentalUseMultipleOriginColorsAndGradients as useMultipleOriginColorsAndGradients,
	__experimentalUseBorderProps as useBorderProps,
} from '@wordpress/block-editor';
import { compose } from '@wordpress/compose';
import { dimRatioToClass } from './utils';
import type { OverlayColorValue, PostFeaturedImageAttributes } from './types';

interface OverlayProps {
	attributes: PostFeaturedImageAttributes;
	setAttributes?: ( attrs: Partial< PostFeaturedImageAttributes > ) => void;
	clientId?: string;
}

interface OverlayInnerProps extends OverlayProps {
	overlayColor: OverlayColorValue;
}

const Overlay = ( { attributes, overlayColor }: OverlayInnerProps ) => {
	const { dimRatio } = attributes;
	const { gradientClass, gradientValue } = __experimentalUseGradient();
	const colorGradientSettings = useMultipleOriginColorsAndGradients();

	const borderProps = useBorderProps(
		attributes as Parameters< typeof useBorderProps >[ 0 ]
	);
	const overlayStyles = {
		backgroundColor: overlayColor.color,
		backgroundImage: gradientValue,
		...borderProps.style,
	};

	if ( ! colorGradientSettings.hasColorsOrGradients || ! dimRatio ) {
		return null;
	}

	return (
		<span
			aria-hidden="true"
			className={ clsx(
				'wp-block-post-featured-image__overlay',
				dimRatioToClass( dimRatio ),
				{
					...( overlayColor.class
						? { [ overlayColor.class ]: overlayColor.class }
						: {} ),
					'has-background-dim': dimRatio !== undefined,
					'has-background-gradient': gradientValue,
					...( gradientClass
						? { [ gradientClass ]: gradientClass }
						: {} ),
				},
				borderProps.className
			) }
			style={ overlayStyles }
		/>
	);
};

export default compose( [
	withColors( { overlayColor: 'background-color' } ),
] )( Overlay ) as ComponentType< OverlayProps >;
