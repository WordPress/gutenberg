import { store } from '@wordpress/block-editor';
import {
	Modal,
	Button as WCButton,
	Flex,
	FlexItem,
} from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { fullscreen } from '@wordpress/icons';
import { useViewportMatch } from '@wordpress/compose';
import type {
	ClassicEditProps,
	ModalAuxiliaryActionsProps,
	ModalEditProps,
	TinyMCEEditor,
} from './types';

function ModalAuxiliaryActions( {
	onClick,
	isModalFullScreen,
}: ModalAuxiliaryActionsProps ) {
	// 'small' to match the rules in editor.scss.
	const isMobileViewport = useViewportMatch( 'small', '<' );
	if ( isMobileViewport ) {
		return null;
	}

	return (
		<WCButton
			size="compact"
			onClick={ onClick }
			icon={ fullscreen }
			isPressed={ isModalFullScreen }
			label={
				isModalFullScreen
					? __( 'Exit fullscreen' )
					: __( 'Enter fullscreen' )
			}
		/>
	);
}

function ClassicEdit( props: ClassicEditProps ) {
	const styles = useSelect(
		( select ) => select( store ).getSettings().styles
	);
	useEffect( () => {
		const { baseURL, suffix, settings } = window.wpEditorL10n!.tinymce;

		window.tinymce!.EditorManager.overrideDefaults( {
			base_url: baseURL,
			suffix,
		} );

		window.wp!.oldEditor.initialize( props.id, {
			tinymce: {
				...settings,
				setup( editor: TinyMCEEditor ) {
					editor.on( 'init', () => {
						const doc = editor.getDoc();
						( styles as Array< { css: string } > ).forEach(
							( { css } ) => {
								const styleEl = doc.createElement( 'style' );
								styleEl.innerHTML = css;
								doc.head.appendChild( styleEl );
							}
						);

						// TinyMCE uses Escape to move focus from its toolbar back to the editor.
						editor
							.getContainer()
							.addEventListener( 'keydown', ( event ) => {
								if ( event.key === 'Escape' ) {
									event.preventDefault();
								}
							} );
					} );
				},
			},
		} );

		return () => {
			window.wp!.oldEditor.remove( props.id );
		};
	}, [] );

	return <textarea { ...props } />;
}

export default function ModalEdit( {
	clientId,
	content,
	onClose,
	onChange,
}: ModalEditProps ) {
	const [ isModalFullScreen, setIsModalFullScreen ] = useState( false );
	const id = `editor-${ clientId }`;

	return (
		<Modal
			title={ __( 'Classic Editor' ) }
			onRequestClose={ onClose }
			shouldCloseOnClickOutside={ false }
			overlayClassName="block-editor-freeform-modal"
			isFullScreen={ isModalFullScreen }
			className="block-editor-freeform-modal__content"
			headerActions={
				<ModalAuxiliaryActions
					onClick={ () =>
						setIsModalFullScreen( ! isModalFullScreen )
					}
					isModalFullScreen={ isModalFullScreen }
				/>
			}
		>
			<ClassicEdit id={ id } defaultValue={ content } />
			<Flex
				className="block-editor-freeform-modal__actions"
				justify="flex-end"
				expanded={ false }
			>
				<FlexItem>
					<WCButton
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ onClose }
					>
						{ __( 'Cancel' ) }
					</WCButton>
				</FlexItem>
				<FlexItem>
					<WCButton
						__next40pxDefaultSize
						variant="primary"
						onClick={ () => {
							onChange( window.wp!.oldEditor.getContent( id ) );
							onClose();
						} }
					>
						{ __( 'Save' ) }
					</WCButton>
				</FlexItem>
			</Flex>
		</Modal>
	);
}
