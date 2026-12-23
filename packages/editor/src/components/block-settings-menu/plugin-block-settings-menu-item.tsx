import {
	BlockSettingsMenuControls,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import type { BlockTypeIconRender } from '@wordpress/blocks';
import { compose } from '@wordpress/compose';
import type { ComponentProps } from 'react';
import { unlock } from '../../lock-unlock';

const { BlockSettingsMenuItem } = unlock( blockEditorPrivateApis );

const isEverySelectedBlockAllowed = ( selected: string[], allowed: string[] ) =>
	selected.filter( ( id ) => ! allowed.includes( id ) ).length === 0;

/**
 * Plugins may want to add an item to the menu either for every block
 * or only for the specific ones provided in the `allowedBlocks` component property.
 *
 * If there are multiple blocks selected the item will be rendered if every block
 * is of one allowed type (not necessarily the same).
 *
 * @param selectedBlocks Array containing the names of the blocks selected
 * @param allowedBlocks  Array containing the names of the blocks allowed
 * @return Whether the item will be rendered or not.
 */
const shouldRenderItem = (
	selectedBlocks: string[],
	allowedBlocks?: string[]
): boolean =>
	! Array.isArray( allowedBlocks ) ||
	isEverySelectedBlockAllowed( selectedBlocks, allowedBlocks );

/**
 * Renders a new item in the block settings menu.
 *
 * @param props                 Component props.
 * @param [props.allowedBlocks] An array containing a list of block names for which the item should be shown. If not present, it'll be rendered for any block. If multiple blocks are selected, it'll be shown if and only if all of them are in the allowed list.
 * @param [props.icon]          The [Dashicon](https://developer.wordpress.org/resource/dashicons/) icon slug string, or an SVG WP element.
 * @param props.label           The menu item text.
 * @param props.onClick         Callback function to be executed when the user click the menu item.
 * @param [props.small]         Has no effect. The label is always shown.
 * @param [props.role]          The ARIA role for the menu item.
 *
 * @example
 * ```js
 * // Using ES5 syntax
 * var __ = wp.i18n.__;
 * var PluginBlockSettingsMenuItem = wp.editor.PluginBlockSettingsMenuItem;
 *
 * function doOnClick(){
 * 	// To be called when the user clicks the menu item.
 * }
 *
 * function MyPluginBlockSettingsMenuItem() {
 * 	return React.createElement(
 * 		PluginBlockSettingsMenuItem,
 * 		{
 * 			allowedBlocks: [ 'core/paragraph' ],
 * 			icon: 'dashicon-name',
 * 			label: __( 'Menu item text' ),
 * 			onClick: doOnClick,
 * 		}
 * 	);
 * }
 * ```
 *
 * @example
 * ```jsx
 * // Using ESNext syntax
 * import { __ } from '@wordpress/i18n';
 * import { PluginBlockSettingsMenuItem } from '@wordpress/editor';
 *
 * const doOnClick = ( ) => {
 *     // To be called when the user clicks the menu item.
 * };
 *
 * const MyPluginBlockSettingsMenuItem = () => (
 *     <PluginBlockSettingsMenuItem
 * 		allowedBlocks={ [ 'core/paragraph' ] }
 * 		icon='dashicon-name'
 * 		label={ __( 'Menu item text' ) }
 * 		onClick={ doOnClick } />
 * );
 * ```
 *
 * @return The rendered component.
 */
const PluginBlockSettingsMenuItem = ( {
	allowedBlocks,
	icon,
	label,
	onClick,
	small,
	role,
}: {
	allowedBlocks?: string[];
	icon?: BlockTypeIconRender;
	label: string;
	onClick: () => void;
	small?: boolean;
	role?: string;
} ) => (
	<BlockSettingsMenuControls>
		{ ( { selectedBlocks, onClose } ) => {
			if ( ! shouldRenderItem( selectedBlocks, allowedBlocks ) ) {
				return null;
			}
			return (
				<BlockSettingsMenuItem
					onClick={ compose( onClick, onClose! ) }
					icon={
						icon as ComponentProps<
							typeof BlockSettingsMenuItem
						>[ 'icon' ]
					}
					label={ small ? label : undefined }
					role={ role }
				>
					{ ! small && label }
				</BlockSettingsMenuItem>
			);
		} }
	</BlockSettingsMenuControls>
);

export default PluginBlockSettingsMenuItem;
