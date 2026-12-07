import { useSelect, useDispatch } from '@wordpress/data';
import { decodeEntities } from '@wordpress/html-entities';
import { Button } from '@wordpress/components';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of the new Menu, pending WordPress/gutenberg#76135.
	Menu,
} from '@wordpress/ui';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useEntityRecord, store as coreStore } from '@wordpress/core-data';
import PostPanelRow from '../post-panel-row';
import { store as editorStore } from '../../store';
import SwapTemplateButton, { SwapTemplateModal } from './swap-template-button';
import ResetDefaultTemplate from './reset-default-template';
import { unlock } from '../../lock-unlock';
import CreateNewTemplate from './create-new-template';
import CreateNewTemplateModal from './create-new-template-modal';
import { useEditTemplate } from './use-edit-template';

export default function BlockThemeControl() {
	const { isTemplateHidden, hasRenderingMode, id } = useSelect(
		( select ) => {
			const {
				getRenderingMode,
				getEditorSettings,
				getCurrentTemplateId,
			} = unlock( select( editorStore ) );
			return {
				isTemplateHidden: getRenderingMode() === 'post-only',
				hasRenderingMode: !! getEditorSettings().renderingMode,
				id: getCurrentTemplateId(),
			};
		},
		[]
	);
	const { canEditTemplate, editTemplate } = useEditTemplate();

	const { editedRecord: template, hasResolved } = useEntityRecord< {
		id: string | number;
		title: string;
	} >( 'postType', 'wp_template', id! );
	const { setRenderingMode, setDefaultRenderingMode } = unlock(
		useDispatch( editorStore )
	);

	const canCreateTemplate = useSelect(
		( select ) =>
			!! select( coreStore ).canUser( 'create', {
				kind: 'postType',
				name: 'wp_template',
			} ),
		[]
	);

	const [ popoverAnchor, setPopoverAnchor ] =
		useState< HTMLDivElement | null >( null );
	const [ activeModal, setActiveModal ] = useState<
		'swap' | 'create' | null
	>( null );

	if ( ! hasResolved ) {
		return null;
	}

	return (
		<>
			<PostPanelRow label={ __( 'Template' ) } ref={ setPopoverAnchor }>
				<Menu.Root modal={ false }>
					<Menu.Trigger
						render={
							<Button
								size="compact"
								variant="tertiary"
								tooltipPosition="middle left"
								label={ __( 'Template options' ) }
							/>
						}
					>
						{ decodeEntities( template.title ?? '' ) }
					</Menu.Trigger>
					<Menu.Popup
						className="editor-post-template__dropdown"
						positioner={
							<Menu.Positioner
								anchor={ popoverAnchor }
								side="left"
								align="start"
								sideOffset={ 36 }
							/>
						}
					>
						<Menu.Group>
							{ canEditTemplate && (
								<Menu.Item onClick={ editTemplate }>
									<Menu.ItemLabel>
										{ __( 'Edit template' ) }
									</Menu.ItemLabel>
								</Menu.Item>
							) }
							<SwapTemplateButton
								onClick={ () => setActiveModal( 'swap' ) }
								// The menu has its own "Use default template" item.
								includeDefaultTemplate={ false }
							/>
							<ResetDefaultTemplate />
							{ canCreateTemplate && (
								<CreateNewTemplate
									onClick={ () => setActiveModal( 'create' ) }
								/>
							) }
						</Menu.Group>
						{ ! hasRenderingMode && (
							<>
								<Menu.Separator />
								<Menu.Group>
									<Menu.CheckboxItem
										checked={ ! isTemplateHidden }
										closeOnClick={ false }
										onCheckedChange={ ( checked ) => {
											const newRenderingMode = checked
												? 'template-locked'
												: 'post-only';
											setRenderingMode(
												newRenderingMode
											);
											setDefaultRenderingMode(
												newRenderingMode
											);
										} }
									>
										<Menu.ItemLabel>
											{ __( 'Show template' ) }
										</Menu.ItemLabel>
									</Menu.CheckboxItem>
								</Menu.Group>
							</>
						) }
					</Menu.Popup>
				</Menu.Root>
			</PostPanelRow>
			{ activeModal === 'swap' && (
				<SwapTemplateModal
					onRequestClose={ () => setActiveModal( null ) }
					includeDefaultTemplate={ false }
				/>
			) }
			{ activeModal === 'create' && (
				<CreateNewTemplateModal
					onClose={ () => setActiveModal( null ) }
				/>
			) }
		</>
	);
}
