import { addFilter } from '@wordpress/hooks';
import { createHigherOrderComponent } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import {
	BlockControls,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import {
	Button as WCButton,
	ToolbarButton,
	ToolbarGroup,
} from '@wordpress/components';
import { store as coreStore } from '@wordpress/core-data';
import { Stack } from '@wordpress/ui';
import { store as editorStore } from '../store';
import { unlock } from '../lock-unlock';
import type { BlockEditComponent, HookBlockEditProps } from './types';

const { PrivateBlockInspectorEditOriginal } = unlock( blockEditorPrivateApis );

/**
 * POC: "Edit template" for the Content block while a page shows its template,
 * in the same places as a synced pattern's "Edit original".
 *
 * @param props          Component props.
 * @param props.clientId The Content block's client ID.
 */
function EditTemplateControls( { clientId }: { clientId: string } ) {
	const { templateId, onNavigateToEntityRecord } = useSelect( ( select ) => {
		const { getEditorSettings, getCurrentTemplateId, getRenderingMode } =
			select( editorStore );
		const canEditTemplate = !! select( coreStore ).canUser( 'create', {
			kind: 'postType',
			name: 'wp_template',
		} );
		return {
			templateId:
				canEditTemplate && getRenderingMode() === 'template-locked'
					? getCurrentTemplateId()
					: undefined,
			onNavigateToEntityRecord: getEditorSettings()
				.onNavigateToEntityRecord as
				| ( ( args: {
						postId: string | number;
						postType: string;
				  } ) => void )
				| undefined,
		};
	}, [] );

	if ( ! templateId || ! onNavigateToEntityRecord ) {
		return null;
	}

	const editTemplate = () =>
		onNavigateToEntityRecord( {
			postId: templateId,
			postType: 'wp_template',
		} );

	return (
		<>
			<BlockControls group="other">
				<ToolbarGroup>
					<ToolbarButton onClick={ editTemplate }>
						{ __( 'Edit template' ) }
					</ToolbarButton>
				</ToolbarGroup>
			</BlockControls>
			<PrivateBlockInspectorEditOriginal.Fill>
				{ ( { clientId: inspectedClientId }: { clientId: string } ) =>
					inspectedClientId === clientId && (
						<Stack
							direction="column"
							className="block-editor-block-inspector-edit-contents"
						>
							<WCButton
								className="block-editor-block-inspector-edit-contents__button"
								__next40pxDefaultSize
								variant="secondary"
								onClick={ editTemplate }
							>
								{ __( 'Edit template' ) }
							</WCButton>
						</Stack>
					)
				}
			</PrivateBlockInspectorEditOriginal.Fill>
		</>
	);
}

const withPostContentEditTemplate = createHigherOrderComponent(
	( BlockEdit: BlockEditComponent ) => ( props: HookBlockEditProps ) => (
		<>
			<BlockEdit key="edit" { ...props } />
			{ props.isSelected && props.name === 'core/post-content' && (
				<EditTemplateControls clientId={ props.clientId } />
			) }
		</>
	),
	'withPostContentEditTemplate'
);

addFilter(
	'editor.BlockEdit',
	'core/editor/with-post-content-edit-template',
	withPostContentEditTemplate
);
