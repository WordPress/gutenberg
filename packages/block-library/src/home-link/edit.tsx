import type { MouseEvent } from 'react';
import type { BlockEditProps } from '@wordpress/blocks';
import clsx from 'clsx';
import {
	InspectorControls,
	RichText,
	useBlockProps,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import {
	Button as WCButton,
	CheckboxControl as WCCheckboxControl,
	TextControl,
	TextareaControl as WCTextareaControl,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { external } from '@wordpress/icons';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import { useToolsPanelDropdownMenuProps } from '../utils/hooks';
import type { HomeLinkAttributes, HomeLinkContext } from './types';

const preventDefault = ( event: MouseEvent< HTMLAnchorElement > ) =>
	event.preventDefault();

export default function HomeEdit( {
	attributes,
	setAttributes,
	context,
}: BlockEditProps< HomeLinkAttributes > & {
	context: HomeLinkContext;
} ) {
	const {
		homeUrl,
		onNavigateToEntityRecord,
		frontPageId,
		frontPageTemplateId,
	} = useSelect( ( select ) => {
		const { getEntityRecord, getDefaultTemplateId, canUser } =
			select( coreStore );

		// Site index.
		const baseUrl = (
			getEntityRecord( 'root', '__unstableBase' ) as
				{ home?: string } | undefined
		 )?.home;

		// Front-page data (only available if the user can read site settings).
		const canReadSettings = canUser( 'read', {
			kind: 'root',
			name: 'site',
		} );
		const site = (
			canReadSettings ? getEntityRecord( 'root', 'site' ) : null
		) as { show_on_front?: string; page_on_front?: number } | null;
		const resolvedFrontPageId =
			site?.show_on_front === 'page' ? site?.page_on_front : null;

		// When no specific front page is set, fall back to the front-page template.
		const resolvedFrontPageTemplateId = ! resolvedFrontPageId
			? getDefaultTemplateId( { slug: 'front-page' } )
			: null;

		return {
			homeUrl: baseUrl,
			onNavigateToEntityRecord: select( blockEditorStore ).getSettings()
				.onNavigateToEntityRecord as
				| ( ( args: {
						postId: number | string;
						postType: string;
				  } ) => void )
				| undefined,
			frontPageId: resolvedFrontPageId,
			frontPageTemplateId: resolvedFrontPageTemplateId,
		};
	}, [] );

	const { label, opensInNewTab, description } = attributes;
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	// The block's own colors come from the color block support and replace Navigation's.
	const hasOwnTextColor =
		!! attributes.textColor || !! attributes.style?.color?.text;
	const hasOwnBackgroundColor =
		!! attributes.backgroundColor || !! attributes.style?.color?.background;
	const textColor = hasOwnTextColor ? undefined : context.textColor;
	const customTextColor = hasOwnTextColor
		? undefined
		: context.style?.color?.text;
	const backgroundColor = hasOwnBackgroundColor
		? undefined
		: context.backgroundColor;
	const customBackgroundColor = hasOwnBackgroundColor
		? undefined
		: context.style?.color?.background;

	const blockProps = useBlockProps( {
		className: clsx( 'wp-block-navigation-item', {
			'has-text-color': !! textColor || !! customTextColor,
			[ `has-${ textColor }-color` ]: !! textColor,
			'has-background': !! backgroundColor || !! customBackgroundColor,
			[ `has-${ backgroundColor }-background-color` ]: !! backgroundColor,
		} ),
		// Undefined keys would replace the color support's inline styles.
		style: {
			...( customTextColor && { color: customTextColor } ),
			...( customBackgroundColor && {
				backgroundColor: customBackgroundColor,
			} ),
		},
	} );

	return (
		<>
			<InspectorControls group="content">
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () => {
						setAttributes( {
							label: undefined,
							opensInNewTab: false,
							description: '',
						} );
					} }
					dropdownMenuProps={ dropdownMenuProps }
				>
					<ToolsPanelItem
						hasValue={ () => !! label }
						label={ __( 'Text' ) }
						onDeselect={ () =>
							setAttributes( { label: undefined } )
						}
						isShownByDefault
					>
						<TextControl
							label={ __( 'Text' ) }
							value={ label ? stripHTML( label ) : '' }
							onChange={ ( labelValue ) => {
								setAttributes( {
									label: labelValue || undefined,
								} );
							} }
							placeholder={ __( 'Home' ) }
							autoComplete="off"
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						hasValue={ () => !! opensInNewTab }
						label={ __( 'Open in new tab' ) }
						onDeselect={ () =>
							setAttributes( { opensInNewTab: false } )
						}
						isShownByDefault
					>
						<WCCheckboxControl
							label={ __( 'Open in new tab' ) }
							checked={ opensInNewTab }
							onChange={ ( value ) =>
								setAttributes( { opensInNewTab: value } )
							}
						/>
					</ToolsPanelItem>
					{ onNavigateToEntityRecord &&
						( frontPageId || frontPageTemplateId ) && (
							<WCButton
								variant="secondary"
								onClick={ () => {
									if ( frontPageId ) {
										onNavigateToEntityRecord( {
											postId: frontPageId,
											postType: 'page',
										} );
									} else {
										onNavigateToEntityRecord( {
											postId: frontPageTemplateId!,
											postType: 'wp_template',
										} );
									}
								} }
								__next40pxDefaultSize
								className="navigation-link-to__action-button"
							>
								{ __( 'Edit' ) }
							</WCButton>
						) }
					{ homeUrl && (
						<WCButton
							variant="secondary"
							href={ homeUrl }
							target="_blank"
							icon={ external }
							iconPosition="right"
							__next40pxDefaultSize
							className="navigation-link-to__action-button"
						>
							{ __( 'View' ) }
						</WCButton>
					) }
					<ToolsPanelItem
						hasValue={ () => !! description }
						label={ __( 'Description' ) }
						onDeselect={ () =>
							setAttributes( { description: '' } )
						}
						isShownByDefault
					>
						<WCTextareaControl
							label={ __( 'Description' ) }
							value={ description || '' }
							onChange={ ( descriptionValue ) => {
								setAttributes( {
									description: descriptionValue,
								} );
							} }
							help={ __(
								'The description will be displayed in the menu if the current theme supports it.'
							) }
						/>
					</ToolsPanelItem>
				</ToolsPanel>
			</InspectorControls>
			<div { ...blockProps }>
				<a
					className="wp-block-home-link__content wp-block-navigation-item__content"
					href={ homeUrl }
					onClick={ preventDefault }
				>
					<RichText
						identifier="label"
						className="wp-block-home-link__label"
						value={ label }
						onChange={ ( labelValue ) => {
							setAttributes( { label: labelValue || undefined } );
						} }
						aria-label={ __( 'Home link text' ) }
						placeholder={ __( 'Home' ) }
						withoutInteractiveFormatting
					/>
					{ description && (
						<span className="wp-block-navigation-item__description">
							{ description }
						</span>
					) }
				</a>
			</div>
		</>
	);
}
