import { ToolbarButton, Dropdown, ToolbarGroup } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { typography } from '@wordpress/icons';
import { DOWN } from '@wordpress/keycodes';
import deprecated from '@wordpress/deprecated';
import type { KeyboardEvent } from 'react';
import type {
	BlockColorsStyleSelectorProps,
	ColorSelectorIconProps,
	ColorSelectorWrappers,
} from './types';
import { useShowIconLabels } from '../use-show-icon-labels';

/**
 * Color Selector Icon component.
 *
 * @param props           Component properties.
 * @param props.style     Style object.
 * @param props.className Class name for component.
 *
 * @return React Icon component.
 */
const ColorSelectorIcon = ( { style, className }: ColorSelectorIconProps ) => {
	return (
		<div className="block-library-colors-selector__icon-container">
			<div
				className={ `${ className } block-library-colors-selector__state-selection` }
				style={ style }
			>
				{ typography }
			</div>
		</div>
	);
};

/**
 * Renders the Colors Selector Toolbar with the icon button.
 *
 * @param props                 Component properties.
 * @param props.TextColor       Text color component that wraps icon.
 * @param props.BackgroundColor Background color component that wraps icon.
 *
 * @return React toggle button component.
 */
const renderToggleComponent = ( {
	TextColor,
	BackgroundColor,
}: ColorSelectorWrappers ) =>
	function ToggleComponent( {
		onToggle,
		isOpen,
	}: {
		onToggle: () => void;
		isOpen: boolean;
	} ) {
		const showIconLabels = useShowIconLabels();
		const openOnArrowDown = ( event: KeyboardEvent ) => {
			if ( ! isOpen && event.keyCode === DOWN ) {
				event.preventDefault();
				onToggle();
			}
		};

		return (
			<ToolbarGroup>
				<ToolbarButton
					className="components-toolbar__control block-library-colors-selector__toggle"
					label={ __( 'Open Colors Selector' ) }
					showTooltip={ ! showIconLabels }
					onClick={ onToggle }
					onKeyDown={ openOnArrowDown }
					icon={
						<BackgroundColor>
							<TextColor>
								<ColorSelectorIcon />
							</TextColor>
						</BackgroundColor>
					}
				/>
			</ToolbarGroup>
		);
	};

const BlockColorsStyleSelector = ( {
	children,
	...other
}: BlockColorsStyleSelectorProps ) => {
	deprecated( `wp.blockEditor.BlockColorsStyleSelector`, {
		alternative: 'block supports API',
		since: '6.1',
		version: '6.3',
	} );

	return (
		<Dropdown
			popoverProps={ { placement: 'bottom-start' } }
			className="block-library-colors-selector"
			contentClassName="block-library-colors-selector__popover"
			renderToggle={ renderToggleComponent( other ) }
			renderContent={ () => children }
		/>
	);
};

export default BlockColorsStyleSelector;
