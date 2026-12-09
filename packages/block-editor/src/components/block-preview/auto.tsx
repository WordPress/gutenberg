import { useResizeObserver, useRefEffect } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import { memo, useMemo } from '@wordpress/element';
import { Disabled } from '@wordpress/components';
import BlockList from '../block-list';
import Iframe from '../iframe';
import EditorStyles from '../editor-styles';
import { useSettings } from '../use-settings';
import { store } from '../../store';
import type { EditorStylesStyle } from '../editor-styles/types';
import type { AutoBlockPreviewProps, ScaledBlockPreviewProps } from './types';

// This is used to avoid rendering the block list if the sizes change.
const MemoizedBlockList = memo( BlockList );

const MAX_HEIGHT = 2000;
const EMPTY_ADDITIONAL_STYLES: EditorStylesStyle[] = [];

function ScaledBlockPreview( {
	viewportWidth,
	containerWidth,
	minHeight,
	additionalStyles = EMPTY_ADDITIONAL_STYLES,
}: ScaledBlockPreviewProps ) {
	if ( ! viewportWidth ) {
		viewportWidth = containerWidth;
	}

	const [ contentResizeListener, { height: contentHeight } ] =
		useResizeObserver();
	const { styles, themeSupportsLayout } = useSelect( ( select ) => {
		const settings = select( store ).getSettings();
		return {
			// The settings hold the editor styles.
			styles: settings.styles as EditorStylesStyle[] | undefined,
			themeSupportsLayout: settings.supportsLayout,
		};
	}, [] );
	const [ globalLayoutSettings ] = useSettings( 'layout' ) as [
		{ contentSize?: string; wideSize?: string } | undefined,
	];
	const layout = useMemo( () => {
		if ( ! themeSupportsLayout ) {
			return undefined;
		}
		const alignments = [ 'none' ];
		if ( globalLayoutSettings?.wideSize ) {
			alignments.push( 'wide' );
		}
		if ( globalLayoutSettings?.contentSize ) {
			alignments.push( 'full' );
		}
		alignments.push( 'left', 'center', 'right' );
		return {
			...globalLayoutSettings,
			type: 'default',
			alignments,
		};
	}, [ themeSupportsLayout, globalLayoutSettings ] );

	// Avoid scrollbars for pattern previews.
	const editorStyles = useMemo( () => {
		if ( styles ) {
			return [
				...styles,
				{
					css: 'body{height:auto;overflow:hidden;border:none;padding:0;}',
					__unstableType: 'presets',
				},
				...additionalStyles,
			];
		}

		return styles;
	}, [ styles, additionalStyles ] );

	const scale = containerWidth / viewportWidth;
	const aspectRatio = contentHeight
		? containerWidth / ( contentHeight * scale )
		: 0;
	return (
		<Disabled
			className="block-editor-block-preview__content"
			style={ {
				transform: `scale(${ scale })`,
				// Using width + aspect-ratio instead of height here triggers browsers' native
				// handling of scrollbar's visibility. It prevents the flickering issue seen
				// in https://github.com/WordPress/gutenberg/issues/52027.
				// See https://github.com/WordPress/gutenberg/pull/52921 for more info.
				aspectRatio,
				maxHeight:
					// A `null` height compares as 0.
					( contentHeight as number ) > MAX_HEIGHT
						? MAX_HEIGHT * scale
						: undefined,
				minHeight,
			} }
		>
			<Iframe
				contentRef={ useRefEffect( ( bodyElement ) => {
					const {
						ownerDocument: { documentElement },
					} = bodyElement;
					documentElement.classList.add(
						'block-editor-block-preview__content-iframe'
					);
					documentElement.style.position = 'absolute';
					documentElement.style.width = '100%';

					// Necessary for contentResizeListener to work.
					bodyElement.style.boxSizing = 'border-box';
					bodyElement.style.position = 'absolute';
					bodyElement.style.width = '100%';
				}, [] ) }
				aria-hidden
				tabIndex={ -1 }
				style={ {
					position: 'absolute',
					width: viewportWidth,
					// React sets no height for `null`.
					height: contentHeight as number | undefined,
					pointerEvents: 'none',
					// This is a catch-all max-height for patterns.
					// See: https://github.com/WordPress/gutenberg/pull/38175.
					maxHeight: MAX_HEIGHT,
					minHeight:
						scale !== 0 && scale < 1 && minHeight
							? minHeight / scale
							: minHeight,
				} }
			>
				<EditorStyles styles={ editorStyles } />
				{ contentResizeListener }
				<MemoizedBlockList renderAppender={ false } layout={ layout } />
			</Iframe>
		</Disabled>
	);
}

export default function AutoBlockPreview( props: AutoBlockPreviewProps ) {
	const [ containerResizeListener, { width: containerWidth } ] =
		useResizeObserver();

	return (
		<>
			<div style={ { position: 'relative', width: '100%', height: 0 } }>
				{ containerResizeListener }
			</div>
			<div className="block-editor-block-preview__container">
				{ !! containerWidth && (
					<ScaledBlockPreview
						{ ...props }
						containerWidth={ containerWidth }
					/>
				) }
			</div>
		</>
	);
}
