import clsx from 'clsx';
import type { ReactNode } from 'react';
import {
	InspectorControls,
	useBlockProps,
	store as blockEditorStore,
	__experimentalUseBorderProps as useBorderProps,
	__experimentalGetShadowClassesAndStyles as getShadowClassesAndStyles,
} from '@wordpress/block-editor';
import type { BlockStyle, BlockStyleState } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import {
	RangeControl,
	ResizableBox,
	ToggleControl,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { __, isRTL } from '@wordpress/i18n';
import { Link, Text } from '@wordpress/ui';
import { addQueryArgs, removeQueryArgs } from '@wordpress/url';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import {
	getStateDimensions,
	resetStateDimensions,
	setStateDimensions,
} from '../utils/style-state';
import { useCommentAvatar, useUserAvatar } from './hooks';
import UserControl from './user-control';
import type { AvatarAttributes, AvatarBlockContext, AvatarData } from './types';

/**
 * Returns the active avatar size value in pixels.
 *
 * @param attributes            Avatar block attributes.
 * @param selectedStyleState    Currently selected block style state.
 * @param hasSelectedStyleState Whether a block style state is active.
 * @return Active size in pixels.
 */
function getActiveAvatarSize(
	attributes: AvatarAttributes,
	selectedStyleState: BlockStyleState | undefined,
	hasSelectedStyleState: boolean | undefined
): number {
	if ( hasSelectedStyleState ) {
		const width = getStateDimensions(
			attributes?.style as BlockStyle | undefined,
			selectedStyleState
		)?.width;
		if ( typeof width === 'string' ) {
			const parsed = parseInt( width, 10 );
			if ( ! Number.isNaN( parsed ) ) {
				return parsed;
			}
		}
	}

	return attributes?.size ?? 96;
}

/**
 * Returns updated block attributes after changing the avatar size.
 *
 * @param attributes            Avatar block attributes.
 * @param selectedStyleState    Currently selected block style state.
 * @param hasSelectedStyleState Whether a block style state is active.
 * @param newSize               Selected image size in pixels.
 * @return Attributes to set on the block.
 */
function getUpdatedAvatarSizeAttributes(
	attributes: AvatarAttributes,
	selectedStyleState: BlockStyleState | undefined,
	hasSelectedStyleState: boolean | undefined,
	newSize: number | null | undefined
): Partial< AvatarAttributes > {
	if ( ! hasSelectedStyleState ) {
		return { size: newSize ?? 96 };
	}

	const dimension = newSize ? `${ newSize }px` : undefined;
	return {
		style: setStateDimensions(
			attributes?.style as BlockStyle | undefined,
			selectedStyleState,
			{
				width: dimension,
				height: dimension,
			}
		),
	};
}

/**
 * Returns the help text explaining where avatars come from, with a link to the
 * Discussion settings where the default avatar is chosen. Only users who can
 * manage the site's settings get it, since nobody else can act on it.
 *
 * @return Help text, or `null` when the user can't manage settings.
 */
function useAvatarHelpText() {
	const canManageSettings = useSelect(
		( select ) =>
			select( coreStore ).canUser( 'update', {
				kind: 'root',
				name: 'site',
			} ),
		[]
	);

	if ( ! canManageSettings ) {
		return null;
	}

	return createInterpolateElement(
		__(
			'Avatars use the Gravatar service. Go to <a>Discussion settings</a> to change the default avatar.'
		),
		{
			a: <Link href="options-discussion.php" openInNewTab />,
		}
	);
}

/**
 * Renders the inspector controls for the `core/avatar` block.
 *
 * @param props                       React props.
 * @param props.setAttributes         Callback for updating block attributes.
 * @param props.avatar                Avatar data returned by `useCommentAvatar` or `useUserAvatar`, with the `minSize` and `maxSize` bounds of the size control.
 * @param props.attributes            Block attributes: `size`, `isLink`, `linkTarget` and `userId`.
 * @param props.selectUser            Whether to render the user selection control.
 * @param props.selectedStyleState    Currently selected block style state.
 * @param props.hasSelectedStyleState Whether a block style state is active.
 *
 * @return React element.
 */
const AvatarInspectorControls = ( {
	setAttributes,
	avatar,
	attributes,
	selectUser,
	selectedStyleState,
	hasSelectedStyleState,
}: {
	setAttributes: ( attrs: Partial< AvatarAttributes > ) => void;
	avatar: AvatarData;
	attributes: AvatarAttributes;
	selectUser: boolean;
	selectedStyleState?: BlockStyleState;
	hasSelectedStyleState?: boolean;
} ) => {
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();
	const helpText = useAvatarHelpText();
	const activeSize = getActiveAvatarSize(
		attributes,
		selectedStyleState,
		hasSelectedStyleState
	);

	const resetAvatarSize = () =>
		hasSelectedStyleState
			? {
					style: resetStateDimensions(
						attributes?.style as BlockStyle | undefined,
						selectedStyleState,
						[ 'width', 'height' ]
					),
				}
			: { size: 96 };

	return (
		<InspectorControls
			group={ hasSelectedStyleState ? 'style-state' : 'default' }
		>
			<ToolsPanel
				label={ __( 'Settings' ) }
				resetAll={ () => {
					if ( hasSelectedStyleState ) {
						setAttributes( resetAvatarSize() );
						return;
					}
					setAttributes( {
						size: 96,
						isLink: false,
						linkTarget: '_self',
						userId: undefined,
					} );
				} }
				dropdownMenuProps={ dropdownMenuProps }
			>
				{ ! hasSelectedStyleState && helpText && (
					<Text className="wp-block-avatar__help-text">
						{ helpText }
					</Text>
				) }
				<ToolsPanelItem
					label={ __( 'Image size' ) }
					isShownByDefault
					hasValue={ () => {
						if ( hasSelectedStyleState ) {
							const stateDimensions = getStateDimensions(
								attributes?.style as BlockStyle | undefined,
								selectedStyleState
							);
							return !! (
								stateDimensions?.width ||
								stateDimensions?.height
							);
						}
						return attributes?.size !== 96;
					} }
					onDeselect={ () => setAttributes( resetAvatarSize() ) }
				>
					<RangeControl
						label={ __( 'Image size' ) }
						onChange={ ( newSize ) =>
							setAttributes(
								getUpdatedAvatarSizeAttributes(
									attributes,
									selectedStyleState,
									hasSelectedStyleState,
									newSize
								)
							)
						}
						// @ts-expect-error Bug: `minSize` is an avatar URL key, so it is a string.
						min={ avatar.minSize }
						max={ avatar.maxSize }
						initialPosition={ activeSize }
						value={ activeSize }
					/>
				</ToolsPanelItem>
				{ ! hasSelectedStyleState && (
					<>
						<ToolsPanelItem
							label={ __( 'Link to user profile' ) }
							isShownByDefault
							hasValue={ () => attributes?.isLink }
							onDeselect={ () =>
								setAttributes( { isLink: false } )
							}
						>
							<ToggleControl
								label={ __( 'Link to user profile' ) }
								onChange={ () =>
									setAttributes( {
										isLink: ! attributes.isLink,
									} )
								}
								checked={ attributes.isLink }
							/>
						</ToolsPanelItem>
						{ attributes.isLink && (
							<ToolsPanelItem
								label={ __( 'Open in new tab' ) }
								isShownByDefault
								hasValue={ () =>
									attributes?.linkTarget !== '_self'
								}
								onDeselect={ () =>
									setAttributes( { linkTarget: '_self' } )
								}
							>
								<ToggleControl
									label={ __( 'Open in new tab' ) }
									onChange={ ( value ) =>
										setAttributes( {
											linkTarget: value
												? '_blank'
												: '_self',
										} )
									}
									checked={
										attributes.linkTarget === '_blank'
									}
								/>
							</ToolsPanelItem>
						) }
						{ selectUser && (
							<ToolsPanelItem
								label={ __( 'User' ) }
								isShownByDefault
								hasValue={ () => !! attributes?.userId }
								onDeselect={ () =>
									setAttributes( { userId: undefined } )
								}
							>
								<UserControl
									value={ attributes?.userId }
									onChange={ ( value ) => {
										setAttributes( {
											userId: value,
										} );
									} }
								/>
							</ToolsPanelItem>
						) }
					</>
				) }
			</ToolsPanel>
		</InspectorControls>
	);
};

/**
 * Wraps the avatar image in a placeholder link when the block links to the user
 * profile. The link is inert in the editor: it points at a fragment and its
 * click handler prevents navigation.
 *
 * @param props          React props.
 * @param props.children Avatar image to wrap.
 * @param props.isLink   Whether to wrap the children in a link.
 *
 * @return The children, wrapped in a link when `isLink` is true.
 */
const AvatarLinkWrapper = ( {
	children,
	isLink,
}: {
	children: ReactNode;
	isLink: boolean;
} ) =>
	isLink ? (
		<a
			href="#avatar-pseudo-link"
			className="wp-block-avatar__link"
			onClick={ ( event ) => event.preventDefault() }
		>
			{ children }
		</a>
	) : (
		children
	);

/**
 * Renders the avatar image inside a `ResizableBox` so its size can be adjusted
 * by dragging. Resizing keeps the aspect ratio and updates the `size` attribute.
 *
 * @param props                       React props.
 * @param props.setAttributes         Callback for updating block attributes.
 * @param props.attributes            Block attributes: `size` and `isLink`, plus the border and shadow support values applied to the image.
 * @param props.avatar                Avatar data returned by `useCommentAvatar` or `useUserAvatar`, with the image `src` and `alt` and the `minSize` and `maxSize` resize bounds.
 * @param props.blockProps            Props returned by `useBlockProps`, applied to the wrapper element.
 * @param props.isSelected            Whether the block is selected. Resize handles are only shown when it is.
 * @param props.selectedStyleState    Currently selected block style state.
 * @param props.hasSelectedStyleState Whether a block style state is active.
 *
 * @return React element.
 */
const ResizableAvatar = ( {
	setAttributes,
	attributes,
	avatar,
	blockProps,
	isSelected,
	selectedStyleState,
	hasSelectedStyleState,
}: {
	setAttributes: ( attrs: Partial< AvatarAttributes > ) => void;
	attributes: AvatarAttributes;
	avatar: AvatarData;
	blockProps: Record< string, unknown >;
	isSelected: boolean;
	selectedStyleState?: BlockStyleState;
	hasSelectedStyleState?: boolean;
} ) => {
	const borderProps = useBorderProps( attributes );
	const shadowProps = getShadowClassesAndStyles( attributes );
	const activeSize = getActiveAvatarSize(
		attributes,
		selectedStyleState,
		hasSelectedStyleState
	);
	const doubledSizedSrc = addQueryArgs(
		// @ts-expect-error `removeQueryArgs` takes the keys as rest arguments; the array works only because `delete` stringifies it.
		removeQueryArgs( avatar?.src, [ 's' ] ),
		{
			s: activeSize * 2,
		}
	);
	return (
		<div { ...blockProps }>
			<AvatarLinkWrapper isLink={ attributes.isLink }>
				<ResizableBox
					size={ {
						width: activeSize,
						height: activeSize,
					} }
					showHandle={ isSelected }
					onResizeStop={ ( event, direction, elt, delta ) => {
						setAttributes(
							getUpdatedAvatarSizeAttributes(
								attributes,
								selectedStyleState,
								hasSelectedStyleState,
								parseInt(
									String(
										activeSize +
											( delta.height || delta.width )
									),
									10
								)
							)
						);
					} }
					lockAspectRatio
					enable={ {
						top: false,
						right: ! isRTL(),
						bottom: true,
						left: isRTL(),
					} }
					minWidth={ avatar.minSize }
					maxWidth={ avatar.maxSize }
				>
					<img
						src={ doubledSizedSrc }
						alt={ avatar.alt }
						className={ clsx(
							'avatar',
							'avatar-' + activeSize,
							'photo',
							'wp-block-avatar__image',
							borderProps.className
						) }
						style={ {
							...borderProps.style,
							...shadowProps.style,
						} }
					/>
				</ResizableBox>
			</AvatarLinkWrapper>
		</div>
	);
};

/**
 * Renders the block for a comment author, resolving the avatar from the
 * `commentId` context. The user selection control is not offered here because
 * the author is determined by the comment.
 *
 * @param props                       React props.
 * @param props.attributes            Block attributes.
 * @param props.context               Inherited context, from which the comment ID is read.
 * @param props.setAttributes         Callback for updating block attributes.
 * @param props.isSelected            Whether the block is selected.
 * @param props.selectedStyleState    Currently selected block style state.
 * @param props.hasSelectedStyleState Whether a block style state is active.
 *
 * @return React element.
 */
const CommentEdit = ( {
	attributes,
	context,
	setAttributes,
	isSelected,
	selectedStyleState,
	hasSelectedStyleState,
}: BlockEditProps< AvatarAttributes > & {
	context: AvatarBlockContext;
	selectedStyleState?: BlockStyleState;
	hasSelectedStyleState?: boolean;
} ) => {
	const { commentId } = context;
	const blockProps = useBlockProps();
	const avatar = useCommentAvatar( { commentId } );
	return (
		<>
			<AvatarInspectorControls
				avatar={ avatar }
				setAttributes={ setAttributes }
				attributes={ attributes }
				selectUser={ false }
				selectedStyleState={ selectedStyleState }
				hasSelectedStyleState={ hasSelectedStyleState }
			/>
			<ResizableAvatar
				attributes={ attributes }
				avatar={ avatar }
				blockProps={ blockProps }
				isSelected={ isSelected }
				setAttributes={ setAttributes }
				selectedStyleState={ selectedStyleState }
				hasSelectedStyleState={ hasSelectedStyleState }
			/>
		</>
	);
};

/**
 * Renders the block for a user, resolving the avatar from the `userId`
 * attribute when set, and otherwise from the author of the post identified by
 * the `postType` and `postId` context.
 *
 * @param props                       React props.
 * @param props.attributes            Block attributes, from which the `userId` is read.
 * @param props.context               Inherited context, from which the post type and post ID are read.
 * @param props.setAttributes         Callback for updating block attributes.
 * @param props.isSelected            Whether the block is selected.
 * @param props.selectedStyleState    Currently selected block style state.
 * @param props.hasSelectedStyleState Whether a block style state is active.
 *
 * @return React element.
 */
const UserEdit = ( {
	attributes,
	context,
	setAttributes,
	isSelected,
	selectedStyleState,
	hasSelectedStyleState,
}: BlockEditProps< AvatarAttributes > & {
	context: AvatarBlockContext;
	selectedStyleState?: BlockStyleState;
	hasSelectedStyleState?: boolean;
} ) => {
	const { postId, postType } = context;
	const avatar = useUserAvatar( {
		userId: attributes?.userId,
		postId,
		postType,
	} );
	const blockProps = useBlockProps();
	return (
		<>
			<AvatarInspectorControls
				selectUser
				attributes={ attributes }
				avatar={ avatar }
				setAttributes={ setAttributes }
				selectedStyleState={ selectedStyleState }
				hasSelectedStyleState={ hasSelectedStyleState }
			/>

			<ResizableAvatar
				attributes={ attributes }
				avatar={ avatar }
				blockProps={ blockProps }
				isSelected={ isSelected }
				setAttributes={ setAttributes }
				selectedStyleState={ selectedStyleState }
				hasSelectedStyleState={ hasSelectedStyleState }
			/>
		</>
	);
};

/**
 * Renders the `core/avatar` block on the editor. All props are forwarded to
 * either `CommentEdit` or `UserEdit`, depending on whether the block is used
 * inside a comment.
 *
 * @param props                   React props.
 * @param props.attributes        Block attributes.
 * @param props.context           Inherited context.
 * @param props.context.commentId The comment ID when the block is used inside a comment. `null` in the Site Editor, where no comment is resolved but the comment variant is still rendered.
 * @param props.context.postType  The post type of the current post.
 * @param props.context.postId    The ID of the current post.
 * @param props.setAttributes     Callback for updating block attributes.
 * @param props.isSelected        Whether the block is selected.
 *
 * @return React element.
 */
export default function Edit(
	props: BlockEditProps< AvatarAttributes > & { context: AvatarBlockContext }
) {
	const { clientId } = props;
	const { selectedStyleState, hasSelectedStyleState } = useSelect(
		( select ) => {
			const { getSelectedBlockStyleState, hasSelectedBlockStyleState } =
				select( blockEditorStore );
			return {
				selectedStyleState: getSelectedBlockStyleState( clientId ),
				hasSelectedStyleState: hasSelectedBlockStyleState( clientId ),
			};
		},
		[ clientId ]
	);

	const editProps = {
		...props,
		selectedStyleState,
		hasSelectedStyleState,
	};
	// Don't show the Comment Edit controls if we have a comment ID set, or if we're in the Site Editor (where it is `null`).
	if ( props?.context?.commentId || props?.context?.commentId === null ) {
		return <CommentEdit { ...editProps } />;
	}
	return <UserEdit { ...editProps } />;
}
