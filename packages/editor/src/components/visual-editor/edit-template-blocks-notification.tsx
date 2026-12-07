import type { RefObject } from 'react';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import type { WpTemplate } from '@wordpress/core-data';
import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { __experimentalConfirmDialog as ConfirmDialog } from '@wordpress/components';
import { store as editorStore } from '../../store';

/**
 * Component that:
 *
 * - Displays a 'Edit your template to edit this block' notification when the
 *   user is focusing on editing page content and clicks on a disabled template
 *   block.
 * - Displays a 'Edit your template to edit this block' dialog when the user
 *   is focusing on editing page content and double clicks on a disabled
 *   template block.
 * - Skips that dialog for the Front Page template, which only ever renders
 *   the homepage, so editing it can't affect anything else on the site.
 *
 * @param props
 * @param props.contentRef Ref to the block
 *                         editor iframe canvas.
 */
export default function EditTemplateBlocksNotification( {
	contentRef,
}: {
	contentRef: RefObject< HTMLElement | null >;
} ) {
	const { onNavigateToEntityRecord, templateId } = useSelect( ( select ) => {
		const { getEditorSettings, getCurrentTemplateId } =
			select( editorStore );

		return {
			onNavigateToEntityRecord: getEditorSettings()
				.onNavigateToEntityRecord as ( args: {
				postId: string | number;
				postType: string;
			} ) => void,
			templateId: getCurrentTemplateId(),
		};
	}, [] );

	const canEditTemplate = useSelect(
		( select ) =>
			!! select( coreStore ).canUser( 'create', {
				kind: 'postType',
				name: 'wp_template',
			} ),
		[]
	);

	// The Front Page template only renders the homepage, so there's no other
	// content a change could affect and no need to ask for confirmation.
	const isFrontPageTemplate = useSelect(
		( select ) => {
			if ( ! templateId ) {
				return false;
			}
			const template = select( coreStore ).getEntityRecord< WpTemplate >(
				'postType',
				'wp_template',
				templateId
			);
			return template?.slug === 'front-page';
		},
		[ templateId ]
	);

	const [ isDialogOpen, setIsDialogOpen ] = useState( false );

	useEffect( () => {
		const handleDblClick = ( event: MouseEvent ) => {
			if ( ! canEditTemplate ) {
				return;
			}

			if (
				! ( event.target as HTMLElement ).classList.contains(
					'is-root-container'
				) ||
				( event.target as HTMLElement ).dataset?.type ===
					'core/template-part'
			) {
				return;
			}

			if ( ! event.defaultPrevented ) {
				event.preventDefault();
				if ( isFrontPageTemplate ) {
					onNavigateToEntityRecord( {
						postId: templateId!,
						postType: 'wp_template',
					} );
					return;
				}
				setIsDialogOpen( true );
			}
		};

		const canvas = contentRef.current;
		canvas?.addEventListener( 'dblclick', handleDblClick );
		return () => {
			canvas?.removeEventListener( 'dblclick', handleDblClick );
		};
	}, [
		contentRef,
		canEditTemplate,
		isFrontPageTemplate,
		onNavigateToEntityRecord,
		templateId,
	] );

	if ( ! canEditTemplate ) {
		return null;
	}

	return (
		<ConfirmDialog
			isOpen={ isDialogOpen }
			confirmButtonText={ __( 'Edit template' ) }
			onConfirm={ () => {
				setIsDialogOpen( false );
				onNavigateToEntityRecord( {
					postId: templateId!,
					postType: 'wp_template',
				} );
			} }
			onCancel={ () => setIsDialogOpen( false ) }
			size="medium"
		>
			{ __(
				'You’ve tried to select a block that is part of a template that may be used elsewhere on your site. Would you like to edit the template?'
			) }
		</ConfirmDialog>
	);
}
