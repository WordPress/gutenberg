import {
	InspectorControls,
	useBlockProps,
	__experimentalGetSpacingClassesAndStyles as useSpacingProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import {
	ResizableBox,
	RangeControl,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { useEntityProp } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { __, isRTL, sprintf } from '@wordpress/i18n';
import type { BlockEditProps } from '@wordpress/blocks';
import type {
	CommentAuthorAvatarAttributes,
	CommentAuthorAvatarBlockContext,
} from './types';

const DEFAULT_SIZE = 96;

export default function Edit( {
	attributes,
	context: { commentId },
	setAttributes,
	isSelected,
	clientId,
}: BlockEditProps< CommentAuthorAvatarAttributes > & {
	context: CommentAuthorAvatarBlockContext;
} ) {
	const { height, width } = attributes;

	const [ avatars ] = useEntityProp< Record< string, string > >(
		'root',
		'comment',
		'author_avatar_urls',
		commentId
	);

	const [ authorName ] = useEntityProp< string >(
		'root',
		'comment',
		'author_name',
		commentId
	);
	const avatarUrls = avatars ? Object.values( avatars ) : null;
	const sizes = avatars ? Object.keys( avatars ) : null;
	const minSize = sizes ? Number( sizes[ 0 ] ) : 24;
	const maxSize = sizes ? Number( sizes[ sizes.length - 1 ] ) : 96;
	const blockProps = useBlockProps();
	const spacingProps = useSpacingProps( attributes );
	const maxSizeBuffer = Math.floor( maxSize * 2.5 );
	const avatarURL = useSelect( ( select ) => {
		const { __experimentalDiscussionSettings } =
			select( blockEditorStore ).getSettings();

		return (
			__experimentalDiscussionSettings as
				{ avatarURL?: string } | undefined
		 )?.avatarURL;
	}, [] );

	const inspectorControls = (
		<InspectorControls
			group="dimensions"
			resetAllFilter={ ( attrs: Record< string, unknown > ) => ( {
				...attrs,
				width: DEFAULT_SIZE,
				height: DEFAULT_SIZE,
			} ) }
		>
			<ToolsPanelItem
				label={ __( 'Image size' ) }
				isShownByDefault
				panelId={ clientId }
				hasValue={ () => width !== DEFAULT_SIZE }
				onDeselect={ () =>
					setAttributes( {
						width: DEFAULT_SIZE,
						height: DEFAULT_SIZE,
					} )
				}
			>
				<RangeControl
					label={ __( 'Image size' ) }
					onChange={ ( newWidth ) =>
						setAttributes( {
							width: newWidth,
							height: newWidth,
						} )
					}
					min={ minSize }
					max={ maxSizeBuffer }
					initialPosition={ width }
					value={ width }
				/>
			</ToolsPanelItem>
		</InspectorControls>
	);

	const resizableAvatar = (
		<ResizableBox
			size={ {
				width,
				height,
			} }
			showHandle={ isSelected }
			onResizeStop={ ( event, direction, elt, delta ) => {
				setAttributes( {
					height: parseInt( String( height + delta.height ), 10 ),
					width: parseInt( String( width + delta.width ), 10 ),
				} );
			} }
			lockAspectRatio
			enable={ {
				top: false,
				right: ! isRTL(),
				bottom: true,
				left: isRTL(),
			} }
			minWidth={ minSize }
			maxWidth={ maxSizeBuffer }
		>
			<img
				src={
					avatarUrls ? avatarUrls[ avatarUrls.length - 1 ] : avatarURL
				}
				alt={ sprintf(
					/* translators: %s: Comment author name. */
					__( '%s Avatar' ),
					authorName ?? ''
				) }
				{ ...blockProps }
			/>
		</ResizableBox>
	);

	return (
		<>
			{ inspectorControls }
			<div { ...spacingProps }>{ resizableAvatar }</div>
		</>
	);
}
