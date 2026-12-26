import { __ } from '@wordpress/i18n';
import { decodeEntities } from '@wordpress/html-entities';
import {
	Dropdown,
	Button as WCButton,
	Notice as WCNotice,
} from '@wordpress/components';
import { SelectControl } from '@wordpress/ui';
import { useSelect, useDispatch } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import type { Updatable, WpTemplate } from '@wordpress/core-data';
import { __experimentalInspectorPopoverHeader as InspectorPopoverHeader } from '@wordpress/block-editor';
import { useState, useMemo } from '@wordpress/element';
import { addTemplate } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { store as editorStore } from '../../store';
import CreateNewTemplateModal from './create-new-template-modal';
import { useAllowSwitchingTemplates } from './hooks';
import PostPanelRow from '../post-panel-row';
import { useLockedPostSettingProps } from '../suggestion-mode/use-locked-post-field';

// The default template is stored as an empty string, but the select treats an
// empty value as no selection and shows its placeholder.
const DEFAULT_TEMPLATE_VALUE = '//default';

function PostTemplateToggle( {
	isOpen,
	onClick,
}: {
	isOpen: boolean;
	onClick: () => void;
} ) {
	const lockedProps = useLockedPostSettingProps();
	const templateTitle = useSelect( ( select ) => {
		const templateSlug = select( editorStore ).getEditedPostAttribute(
			'template'
		) as string;

		const { supportsTemplateMode, availableTemplates } = select(
			editorStore
		).getEditorSettings() as {
			supportsTemplateMode?: boolean;
			availableTemplates?: Record< string, string >;
		};
		if ( ! supportsTemplateMode && availableTemplates![ templateSlug ] ) {
			return availableTemplates![ templateSlug ];
		}
		const templateId =
			select( coreStore ).canUser( 'create', {
				kind: 'postType',
				name: 'wp_template',
			} ) && select( editorStore ).getCurrentTemplateId();
		const template = templateId
			? ( select( coreStore ).getEditedEntityRecord(
					'postType',
					'wp_template',
					templateId
				) as Updatable< WpTemplate > | false )
			: undefined;
		return (
			( template
				? decodeEntities( template.title ?? '' ) || template.slug
				: undefined ) || availableTemplates?.[ templateSlug ]
		);
	}, [] );

	return (
		<WCButton
			__next40pxDefaultSize
			variant="tertiary"
			aria-expanded={ isOpen }
			aria-label={ __( 'Template options' ) }
			onClick={ onClick }
			{ ...lockedProps }
		>
			{ templateTitle ?? __( 'Default template' ) }
		</WCButton>
	);
}

/**
 * Renders the dropdown content for selecting a post template.
 *
 * @param props         The component props.
 * @param props.onClose The function to close the dropdown.
 *
 * @return The rendered dropdown content.
 */
function PostTemplateDropdownContent( { onClose }: { onClose: () => void } ) {
	const allowSwitchingTemplate = useAllowSwitchingTemplates();
	const {
		availableTemplates,
		fetchedTemplates,
		selectedTemplateSlug,
		canCreate,
		canEdit,
		currentTemplateId,
		onNavigateToEntityRecord,
		getEditorSettings,
	} = useSelect(
		( select ) => {
			const { canUser, getEntityRecords } = select( coreStore );
			const editorSettings = select(
				editorStore
			).getEditorSettings() as {
				availableTemplates?: Record< string, string >;
				supportsTemplateMode?: boolean;
				onNavigateToEntityRecord?: ( args: {
					postId: string | number;
					postType: string;
				} ) => void;
				onNavigateToPreviousEntityRecord?: () => void;
			};
			const canCreateTemplates = canUser( 'create', {
				kind: 'postType',
				name: 'wp_template',
			} );
			const _currentTemplateId =
				select( editorStore ).getCurrentTemplateId();
			return {
				availableTemplates: editorSettings.availableTemplates,
				fetchedTemplates: canCreateTemplates
					? ( getEntityRecords( 'postType', 'wp_template', {
							post_type:
								select( editorStore ).getCurrentPostType(),
							per_page: -1,
						} ) as
							| {
									slug: string;
									title: { rendered: string };
							  }[]
							| null
							| undefined )
					: undefined,
				selectedTemplateSlug: select(
					editorStore
				).getEditedPostAttribute( 'template' ) as string | undefined,
				canCreate:
					allowSwitchingTemplate &&
					canCreateTemplates &&
					editorSettings.supportsTemplateMode,
				canEdit:
					allowSwitchingTemplate &&
					canCreateTemplates &&
					editorSettings.supportsTemplateMode &&
					!! _currentTemplateId,
				currentTemplateId: _currentTemplateId,
				onNavigateToEntityRecord:
					editorSettings.onNavigateToEntityRecord,
				getEditorSettings: select( editorStore ).getEditorSettings,
			};
		},
		[ allowSwitchingTemplate ]
	);

	const options = useMemo(
		() =>
			Object.entries( {
				...availableTemplates,
				...Object.fromEntries(
					( fetchedTemplates ?? [] ).map( ( { slug, title } ) => [
						slug,
						title.rendered,
					] )
				),
			} ).map( ( [ slug, title ] ) => ( {
				value: slug || DEFAULT_TEMPLATE_VALUE,
				label: title,
			} ) ),
		[ availableTemplates, fetchedTemplates ]
	);

	const selectedOption =
		options.find( ( option ) => option.value === selectedTemplateSlug ) ??
		options.find( ( option ) => option.value === DEFAULT_TEMPLATE_VALUE );

	const { editPost } = useDispatch( editorStore );
	const { createSuccessNotice } = useDispatch( noticesStore );
	const [ isCreateModalOpen, setIsCreateModalOpen ] = useState( false );

	return (
		<div className="editor-post-template__classic-theme-dropdown">
			<InspectorPopoverHeader
				title={ __( 'Template' ) }
				help={ __(
					'Templates define the way content is displayed when viewing your site.'
				) }
				actions={
					canCreate
						? [
								{
									icon: addTemplate,
									label: __( 'Add template' ),
									onClick: () => setIsCreateModalOpen( true ),
								},
							]
						: []
				}
				onClose={ onClose }
			/>
			{ ! allowSwitchingTemplate ? (
				<WCNotice status="warning" isDismissible={ false }>
					{ __( 'The posts page template cannot be changed.' ) }
				</WCNotice>
			) : (
				<SelectControl
					hideLabelFromVision
					label={ __( 'Template' ) }
					value={ selectedOption ?? null }
					items={ options }
					onValueChange={ ( item ) =>
						editPost( {
							template:
								! item?.value ||
								item.value === DEFAULT_TEMPLATE_VALUE
									? ''
									: item.value,
						} )
					}
				/>
			) }
			{ canEdit && onNavigateToEntityRecord && (
				<p>
					<WCButton
						__next40pxDefaultSize
						variant="link"
						onClick={ () => {
							onNavigateToEntityRecord( {
								postId: currentTemplateId!,
								postType: 'wp_template',
							} );
							onClose();
							createSuccessNotice(
								__(
									'Editing template. Changes made here affect all posts and pages that use the template.'
								),
								{
									type: 'snackbar',
									actions: [
										{
											label: __( 'Back' ),
											onClick: () =>
												(
													getEditorSettings()
														.onNavigateToPreviousEntityRecord as () => void
												 )(),
										},
									],
								}
							);
						} }
					>
						{ __( 'Edit template' ) }
					</WCButton>
				</p>
			) }
			{ isCreateModalOpen && (
				<CreateNewTemplateModal
					onClose={ () => setIsCreateModalOpen( false ) }
				/>
			) }
		</div>
	);
}

/**
 * Provides a dropdown menu for selecting and managing post templates.
 *
 * The dropdown menu includes a button for toggling the menu, a list of available templates, and options for creating and editing templates.
 *
 * @return The rendered ClassicThemeControl component.
 */
function ClassicThemeControl() {
	const [ popoverAnchor, setPopoverAnchor ] =
		useState< HTMLDivElement | null >( null );
	// Memoize popoverProps to avoid returning a new object every time.
	const popoverProps = useMemo(
		() => ( {
			// Anchor the popover to the middle of the entire row so that it doesn't
			// move around when the label changes.
			anchor: popoverAnchor,
			className: 'editor-post-template__dropdown',
			placement: 'left-start' as const,
			offset: 36,
			shift: true,
		} ),
		[ popoverAnchor ]
	);

	return (
		<PostPanelRow label={ __( 'Template' ) } ref={ setPopoverAnchor }>
			<Dropdown
				popoverProps={ popoverProps }
				focusOnMount
				renderToggle={ ( { isOpen, onToggle } ) => (
					<PostTemplateToggle
						isOpen={ isOpen }
						onClick={ onToggle }
					/>
				) }
				renderContent={ ( { onClose } ) => (
					<PostTemplateDropdownContent onClose={ onClose } />
				) }
			/>
		</PostPanelRow>
	);
}

export default ClassicThemeControl;
