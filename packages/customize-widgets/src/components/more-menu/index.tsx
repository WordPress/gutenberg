import { Button as WCButton } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _x } from '@wordpress/i18n';
import { moreVertical } from '@wordpress/icons';
import { keyboardShortcut } from '@wordpress/keycodes';
import { useShortcut } from '@wordpress/keyboard-shortcuts';
import { store as preferencesStore } from '@wordpress/preferences';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import type { RefObject } from 'react';
import KeyboardShortcutHelpModal from '../keyboard-shortcut-help-modal';
import MoreMenuPreferenceItem from './more-menu-preference-item';

export default function MoreMenu() {
	const [
		isKeyboardShortcutsModalActive,
		setIsKeyboardShortcutsModalVisible,
	] = useState( false );
	const toggleKeyboardShortcutsModal = () =>
		setIsKeyboardShortcutsModalVisible( ! isKeyboardShortcutsModalActive );

	useShortcut(
		'core/customize-widgets/keyboard-shortcuts',
		toggleKeyboardShortcutsModal
	);

	const { toggle } = useDispatch( preferencesStore );

	const [ isMenuOpen, setIsMenuOpen ] = useState( false );
	const menuTriggerRef = useRef< HTMLButtonElement >( undefined );

	/*
	 * Close the menu when the preview is clicked. The preview is an iframe, so
	 * its clicks never reach the outside press handling of the menu, but focus
	 * moving into it blurs the window. Switching to another browser tab blurs
	 * the window too, without moving focus to an iframe, and keeps the menu.
	 */
	useEffect( () => {
		if ( ! isMenuOpen ) {
			return;
		}
		const ownerDocument = menuTriggerRef.current?.ownerDocument;
		const ownerWindow = ownerDocument?.defaultView;
		if ( ! ownerWindow ) {
			return;
		}
		function closeOnFocusInIframe() {
			if ( ownerDocument!.activeElement?.tagName === 'IFRAME' ) {
				setIsMenuOpen( false );
			}
		}
		ownerWindow.addEventListener( 'blur', closeOnFocusInIframe );
		return () => {
			ownerWindow.removeEventListener( 'blur', closeOnFocusInIframe );
		};
	}, [ isMenuOpen ] );

	return (
		<>
			<Menu.Root
				modal={ false }
				open={ isMenuOpen }
				onOpenChange={ setIsMenuOpen }
			>
				<Menu.Trigger
					ref={ menuTriggerRef as RefObject< HTMLButtonElement > }
					render={
						<WCButton
							size="compact"
							icon={ moreVertical }
							label={ __( 'Options' ) }
							showTooltip
							tooltipPosition="bottom"
						/>
					}
				/>
				<Menu.Popup
					className="customize-widgets-more-menu__popup"
					positioner={ <Menu.Positioner align="end" /> }
				>
					<Menu.Group>
						<Menu.GroupLabel>
							{ _x( 'View', 'noun' ) }
						</Menu.GroupLabel>
						<MoreMenuPreferenceItem
							name="fixedToolbar"
							label={ __( 'Top toolbar' ) }
							info={ __(
								'Access all block and document tools in a single place'
							) }
							messageActivated={ __( 'Top toolbar activated' ) }
							messageDeactivated={ __(
								'Top toolbar deactivated'
							) }
						/>
					</Menu.Group>
					<Menu.Separator />
					<Menu.Group>
						<Menu.GroupLabel>{ __( 'Tools' ) }</Menu.GroupLabel>
						<Menu.Item
							onClick={ () =>
								setIsKeyboardShortcutsModalVisible( true )
							}
							shortcut={ keyboardShortcut.access( 'h' ) }
						>
							<Menu.ItemLabel>
								{ __( 'Keyboard shortcuts' ) }
							</Menu.ItemLabel>
						</Menu.Item>
						<Menu.Item
							onClick={ () =>
								toggle(
									'core/customize-widgets',
									'welcomeGuide'
								)
							}
						>
							<Menu.ItemLabel>
								{ __( 'Welcome Guide' ) }
							</Menu.ItemLabel>
						</Menu.Item>
						<Menu.LinkItem
							href={ __(
								'https://wordpress.org/documentation/article/block-based-widgets-editor/'
							) }
							openInNewTab
						>
							<Menu.ItemLabel>{ __( 'Help' ) }</Menu.ItemLabel>
						</Menu.LinkItem>
					</Menu.Group>
					<Menu.Separator />
					<Menu.Group>
						<Menu.GroupLabel>
							{ __( 'Preferences' ) }
						</Menu.GroupLabel>
						<MoreMenuPreferenceItem
							name="keepCaretInsideBlock"
							label={ __( 'Contain text cursor inside block' ) }
							info={ __(
								'Aids screen readers by stopping text caret from leaving blocks.'
							) }
							messageActivated={ __(
								'Contain text cursor inside block activated'
							) }
							messageDeactivated={ __(
								'Contain text cursor inside block deactivated'
							) }
						/>
					</Menu.Group>
				</Menu.Popup>
			</Menu.Root>
			<KeyboardShortcutHelpModal
				isModalActive={ isKeyboardShortcutsModalActive }
				toggleModal={ toggleKeyboardShortcutsModal }
			/>
		</>
	);
}
