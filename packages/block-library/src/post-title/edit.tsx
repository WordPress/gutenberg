import {
	BlockControls,
	InspectorControls,
	useBlockProps,
	PlainText,
	HeadingLevelDropdown,
	useBlockEditingMode,
} from '@wordpress/block-editor';
import {
	ToggleControl,
	TextControl,
	ExternalLink,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import type { BlockEditProps } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';
import { useEntityProp, store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import type { PostTitleAttributes, PostTitleBlockContext } from './types';

type HeadingTagName = 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

export default function PostTitleEdit( {
	attributes: {
		level,
		levelOptions,
		isLink,
		rel,
		linkTarget,
		placeholder,
		fitText,
	},
	setAttributes,
	context: { postType, postId, queryId, query },
}: BlockEditProps< PostTitleAttributes > & {
	context: PostTitleBlockContext;
} ) {
	const TagName = ( level === 0 ? 'p' : `h${ level }` ) as HeadingTagName;
	const isDescendentOfQueryLoop = Number.isFinite( queryId );
	const userCanEdit = useSelect(
		( select ) => {
			/**
			 * useCanEditEntity may trigger an OPTIONS request to the REST API
			 * via the canUser resolver. However, when the Post Title is a
			 * descendant of a Query Loop block, the title cannot be edited. In
			 * order to avoid these unnecessary requests, we call the hook
			 * without the proper data, resulting in returning early without
			 * making them.
			 */
			if ( isDescendentOfQueryLoop ) {
				return false;
			}
			return select( coreStore ).canUser( 'update', {
				kind: 'postType',
				name: postType!,
				id: postId,
			} );
		},
		[ isDescendentOfQueryLoop, postType, postId ]
	);
	const [ rawTitle = '', setTitle, fullTitle ] = useEntityProp<
		string,
		{ rendered?: string }
	>( 'postType', postType!, 'title', postId );
	// Inside a "Links to this post" Query Loop, an untitled post shows a
	// stand-in title. It comes from its own REST field, so other Query Loops
	// keep showing the real, empty title.
	const [ backlinksTitle ] = useEntityProp< string | null >(
		'postType',
		postType!,
		'backlinks_title',
		postId
	);
	const [ link ] = useEntityProp< string >(
		'postType',
		postType!,
		'link',
		postId
	);
	const blockProps = useBlockProps();
	const blockEditingMode = useBlockEditingMode();
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	let titleElement;
	if ( ! postType || ! postId ) {
		const placeholderText = placeholder || __( 'Title' );
		titleElement = (
			<TagName { ...blockProps }>
				{ isLink ? (
					<a
						href="#post-title-pseudo-link"
						onClick={ ( event ) => event.preventDefault() }
					>
						{ placeholderText }
					</a>
				) : (
					placeholderText
				) }
			</TagName>
		);
	} else if ( userCanEdit ) {
		titleElement = isLink ? (
			<TagName { ...blockProps }>
				<PlainText
					tagName="a"
					href={ link }
					target={ linkTarget }
					rel={ rel }
					placeholder={
						! rawTitle.length ? __( '(no title)' ) : undefined
					}
					value={ rawTitle }
					onChange={ setTitle }
					__experimentalVersion={ 2 }
					disableLineBreaks
					// Rich text only sets pre-wrap when white-space is empty,
					// and it does not update that later. Inherit lets fit
					// text's nowrap apply; pre-wrap restores it when fit text
					// is off.
					style={ {
						whiteSpace: fitText ? 'inherit' : 'pre-wrap',
					} }
				/>
			</TagName>
		) : (
			<PlainText
				tagName={ TagName }
				placeholder={ __( '(no title)' ) }
				value={ rawTitle }
				onChange={ setTitle }
				__experimentalVersion={ 2 }
				disableLineBreaks
				{ ...blockProps }
			/>
		);
	} else {
		const renderedTitle = {
			__html:
				fullTitle?.rendered ||
				( query?.linksToCurrent &&
					! query?.inherit &&
					backlinksTitle ) ||
				__( '(no title)' ),
		};
		titleElement = isLink ? (
			<TagName { ...blockProps }>
				<a
					href={ link }
					target={ linkTarget }
					rel={ rel }
					onClick={ ( event ) => event.preventDefault() }
					dangerouslySetInnerHTML={ renderedTitle }
				/>
			</TagName>
		) : (
			<TagName
				{ ...blockProps }
				dangerouslySetInnerHTML={ renderedTitle }
			/>
		);
	}

	return (
		<>
			{ blockEditingMode === 'default' && (
				<>
					<BlockControls group="block">
						<HeadingLevelDropdown
							value={ level }
							options={ levelOptions }
							onChange={ ( newLevel ) =>
								setAttributes( { level: newLevel } )
							}
						/>
					</BlockControls>
					<InspectorControls>
						<ToolsPanel
							label={ __( 'Settings' ) }
							resetAll={ () => {
								setAttributes( {
									rel: '',
									linkTarget: '_self',
									isLink: false,
								} );
							} }
							dropdownMenuProps={ dropdownMenuProps }
						>
							<ToolsPanelItem
								label={ __( 'Make title a link' ) }
								isShownByDefault
								hasValue={ () => isLink }
								onDeselect={ () =>
									setAttributes( { isLink: false } )
								}
							>
								<ToggleControl
									label={ __( 'Make title a link' ) }
									onChange={ () =>
										setAttributes( { isLink: ! isLink } )
									}
									checked={ isLink }
								/>
							</ToolsPanelItem>
							{ isLink && (
								<>
									<ToolsPanelItem
										label={ __( 'Open in new tab' ) }
										isShownByDefault
										hasValue={ () =>
											linkTarget === '_blank'
										}
										onDeselect={ () =>
											setAttributes( {
												linkTarget: '_self',
											} )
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
											checked={ linkTarget === '_blank' }
										/>
									</ToolsPanelItem>
									<ToolsPanelItem
										label={ __( 'Link relation' ) }
										isShownByDefault
										hasValue={ () => !! rel }
										onDeselect={ () =>
											setAttributes( { rel: '' } )
										}
									>
										<TextControl
											label={ __( 'Link relation' ) }
											help={ createInterpolateElement(
												__(
													'The <a>Link Relation</a> attribute defines the relationship between a linked resource and the current document.'
												),
												{
													a: (
														// @ts-expect-error `createInterpolateElement` fills in the children.
														<ExternalLink href="https://developer.mozilla.org/docs/Web/HTML/Attributes/rel" />
													),
												}
											) }
											value={ rel }
											onChange={ ( newRel ) =>
												setAttributes( { rel: newRel } )
											}
										/>
									</ToolsPanelItem>
								</>
							) }
						</ToolsPanel>
					</InspectorControls>
				</>
			) }
			{ titleElement }
		</>
	);
}
