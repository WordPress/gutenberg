import { BlockPreview } from '@wordpress/block-editor';
import type { Block } from '@wordpress/blocks';
import { Button as WCButton, Modal, PanelBody } from '@wordpress/components';
import { useResizeObserver } from '@wordpress/compose';
import { useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { EmptyState, Spinner } from '@wordpress/ui';
import type { RevisionDiffStatus } from './block-diff';

const IMAGE_PREVIEW_STYLES = [
	{ css: 'html, body { background: transparent; padding: 0; }' },
];

function ImagePreview( { block, label }: { block: Block; label: string } ) {
	const { url, alt } = block.attributes;
	const [ size, setSize ] = useState< {
		width: number;
		height: number;
	} | null >();
	const [ frameHeight, setFrameHeight ] = useState( 0 );
	const [ previewHeight, setPreviewHeight ] = useState( 0 );
	const frameRef = useResizeObserver< HTMLDivElement >( ( [ entry ] ) => {
		setFrameHeight( entry.contentRect.height );
	} );
	const previewRef = useResizeObserver< HTMLDivElement >( ( [ entry ] ) => {
		setPreviewHeight( entry.contentRect.height );
	} );

	// BlockPreview renders in an iframe, so it doesn't expose image load events.
	useEffect( () => {
		const image = new window.Image();
		image.onload = () =>
			setSize( {
				width: image.naturalWidth,
				height: image.naturalHeight,
			} );
		image.onerror = () => setSize( null );
		image.src = url as string;
		return () => {
			image.onload = null;
			image.onerror = null;
		};
	}, [ url ] );

	return (
		<figure className="editor-post-revisions-preview__image">
			<figcaption>
				<strong>{ label }</strong>
				{ size && (
					<span>
						{ sprintf(
							/* translators: 1: source image width in pixels, 2: source image height in pixels. */
							__( 'Source: %1$d × %2$d px' ),
							size.width,
							size.height
						) }
					</span>
				) }
			</figcaption>
			<div
				ref={ frameRef }
				className="editor-post-revisions-preview__image-frame"
			>
				{ size === undefined && <Spinner /> }
				{ size === null && (
					<EmptyState.Root role="status">
						<EmptyState.Title>
							{ __( 'Failed to load image.' ) }
						</EmptyState.Title>
					</EmptyState.Root>
				) }
				{ size && (
					<div
						ref={ previewRef }
						role="img"
						aria-label={
							typeof alt === 'string' && alt ? alt : label
						}
						className="editor-post-revisions-preview__image-preview"
						style={ {
							scale: previewHeight
								? Math.min( 1, frameHeight / previewHeight )
								: 0,
						} }
					>
						<BlockPreview
							blocks={ block }
							viewportWidth={ 0 }
							additionalStyles={ IMAGE_PREVIEW_STYLES }
						/>
					</div>
				) }
			</div>
		</figure>
	);
}

export default function ImageRevisionComparison( {
	before,
	after,
}: NonNullable< RevisionDiffStatus[ 'imageComparison' ] > ) {
	const [ isOpen, setIsOpen ] = useState( false );
	return (
		<PanelBody title={ __( 'Image changes' ) } initialOpen>
			<WCButton
				__next40pxDefaultSize
				variant="secondary"
				onClick={ () => setIsOpen( true ) }
			>
				{ __( 'Compare image' ) }
			</WCButton>
			{ isOpen && (
				<Modal
					title={ __( 'Compare image' ) }
					size="large"
					onRequestClose={ () => setIsOpen( false ) }
				>
					<div className="editor-post-revisions-preview__image-comparison">
						<ImagePreview
							block={ before }
							label={ __( 'Before' ) }
						/>
						<ImagePreview block={ after } label={ __( 'After' ) } />
					</div>
				</Modal>
			) }
		</PanelBody>
	);
}
