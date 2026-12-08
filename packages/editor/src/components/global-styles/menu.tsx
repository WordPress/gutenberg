import { useEffect } from '@wordpress/element';
import { isKeyboardEvent, isAppleOS } from '@wordpress/keycodes';
import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import { Button } from '@wordpress/components';
import { useSelect, useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as preferencesStore } from '@wordpress/preferences';
import { moreVertical } from '@wordpress/icons';
import { store as coreStore } from '@wordpress/core-data';
import type { GlobalStylesConfig } from '@wordpress/global-styles-engine';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components
	Menu,
} from '@wordpress/ui';
import { unlock } from '../../lock-unlock';
import { useGlobalStylesReset } from './hooks';

const { usesNativeUndo } = unlock( blockEditorPrivateApis );

/**
 * Action menu with Reset, Welcome Guide, and Additional CSS.
 *
 * @param props                  Component props.
 * @param props.hideWelcomeGuide Whether to hide the Welcome Guide option.
 * @param props.onChangePath     Callback for navigation to different paths (e.g., '/css').
 * @return The Global Styles Action Menu component.
 */
export function GlobalStylesActionMenu( {
	hideWelcomeGuide = false,
	onChangePath,
}: {
	hideWelcomeGuide?: boolean;
	onChangePath: ( path: string ) => void;
} ) {
	const { canReset, resetGlobalStyles } = useGlobalStylesReset();
	const { undo, redo } = useDispatch( coreStore );

	// The Styles screen can be used without an editable canvas, where the
	// editor's undo/redo shortcuts are not mounted.
	useEffect( () => {
		function onKeyDown( event: KeyboardEvent ) {
			if ( event.defaultPrevented || usesNativeUndo( event ) ) {
				return;
			}
			if ( isKeyboardEvent.primary( event, 'z' ) ) {
				event.preventDefault();
				undo();
			} else if (
				isKeyboardEvent.primaryShift( event, 'z' ) ||
				( ! isAppleOS() && isKeyboardEvent.primary( event, 'y' ) )
			) {
				event.preventDefault();
				redo();
			}
		}
		document.addEventListener( 'keydown', onKeyDown );
		return () => document.removeEventListener( 'keydown', onKeyDown );
	}, [ undo, redo ] );
	const { toggle } = useDispatch( preferencesStore );
	const { canEditCSS } = useSelect( ( select ) => {
		const { getEntityRecord, __experimentalGetCurrentGlobalStylesId } =
			select( coreStore );

		const globalStylesId = __experimentalGetCurrentGlobalStylesId();
		const globalStyles = globalStylesId
			? ( getEntityRecord( 'root', 'globalStyles', globalStylesId ) as
					GlobalStylesConfig | undefined )
			: undefined;

		return {
			canEditCSS: !! globalStyles?._links?.[ 'wp:action-edit-css' ],
		};
	}, [] );
	const loadCustomCSS = () => {
		onChangePath( '/css' );
	};
	const hasPrimaryActions = canEditCSS || ! hideWelcomeGuide;

	return (
		<Menu.Root modal={ false }>
			<Menu.Trigger
				render={
					<Button
						icon={ moreVertical }
						label={ __( 'More' ) }
						size="compact"
					/>
				}
			/>
			<Menu.Popup positioner={ <Menu.Positioner align="end" /> }>
				{ hasPrimaryActions && (
					<Menu.Group>
						{ canEditCSS && (
							<Menu.Item onClick={ loadCustomCSS }>
								<Menu.ItemLabel>
									{ __( 'Additional CSS' ) }
								</Menu.ItemLabel>
							</Menu.Item>
						) }
						{ ! hideWelcomeGuide && (
							<Menu.Item
								onClick={ () => {
									toggle(
										'core/edit-site',
										'welcomeGuideStyles'
									);
								} }
							>
								<Menu.ItemLabel>
									{ __( 'Welcome Guide' ) }
								</Menu.ItemLabel>
							</Menu.Item>
						) }
					</Menu.Group>
				) }
				{ hasPrimaryActions && <Menu.Separator /> }
				<Menu.Group>
					<Menu.Item
						onClick={ resetGlobalStyles }
						disabled={ ! canReset }
					>
						<Menu.ItemLabel>
							{ __( 'Reset styles' ) }
						</Menu.ItemLabel>
					</Menu.Item>
				</Menu.Group>
			</Menu.Popup>
		</Menu.Root>
	);
}
