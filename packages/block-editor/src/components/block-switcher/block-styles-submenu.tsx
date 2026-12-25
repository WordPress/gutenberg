import { __ } from '@wordpress/i18n';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of Menu, pending WordPress/gutenberg#76135.
	Menu,
} from '@wordpress/ui';
import { useMemo, useState } from '@wordpress/element';
import type { BlockStyle } from '@wordpress/blocks';
import useStylesForBlocks from '../block-styles/use-styles-for-block';
import { replaceActiveStyle } from '../block-styles/utils';
import PreviewBlockPopover from './preview-block-popover';
import type { BlockStylesSubmenuProps } from './types';

export default function BlockStylesSubmenu( {
	hoveredBlock,
	onSwitch,
	onSubmenuOpenChange,
}: BlockStylesSubmenuProps ) {
	const { clientId } = hoveredBlock;
	const [ hoveredStyle, setHoveredStyle ] = useState< BlockStyle | null >(
		null
	);
	const {
		onSelect,
		stylesToRender,
		activeStyle,
		genericPreviewBlock,
		className,
	} = useStylesForBlocks( {
		clientId,
		onSwitch,
	} );
	const previewBlocks = useMemo( () => {
		if ( ! hoveredStyle || ! genericPreviewBlock ) {
			return null;
		}
		const previewClassName = replaceActiveStyle(
			className,
			activeStyle,
			hoveredStyle
		);
		return [
			{
				...genericPreviewBlock,
				attributes: {
					...( genericPreviewBlock.attributes || {} ),
					className: previewClassName,
				},
			},
		];
	}, [ hoveredStyle, genericPreviewBlock, className, activeStyle ] );

	if ( ! stylesToRender || stylesToRender.length === 0 ) {
		return null;
	}

	const handleOpenChange = ( isOpen: boolean ) => {
		if ( ! isOpen ) {
			setHoveredStyle( null );
		}
		onSubmenuOpenChange?.( isOpen );
	};

	return (
		<Menu.SubmenuRoot onOpenChange={ handleOpenChange }>
			<Menu.SubmenuTrigger>
				<Menu.ItemLabel>{ __( 'Styles' ) }</Menu.ItemLabel>
			</Menu.SubmenuTrigger>
			<Menu.Popup className="block-editor-block-switcher__styles__menugroup">
				{ previewBlocks && (
					<PreviewBlockPopover blocks={ previewBlocks } />
				) }
				<Menu.RadioGroup
					aria-label={ __( 'Styles' ) }
					value={ activeStyle?.name }
					onValueChange={ ( styleName ) => {
						const selectedStyle = stylesToRender.find(
							( style ) => style.name === styleName
						);
						if ( selectedStyle ) {
							onSelect( selectedStyle );
						}
					} }
				>
					{ stylesToRender.map( ( style ) => (
						<Menu.RadioItem
							key={ style.name }
							value={ style.name }
							onMouseEnter={ () => setHoveredStyle( style ) }
							onMouseLeave={ () => setHoveredStyle( null ) }
							onFocus={ () => setHoveredStyle( style ) }
							onBlur={ () => setHoveredStyle( null ) }
						>
							<Menu.ItemLabel>
								{ style.label || style.name }
							</Menu.ItemLabel>
						</Menu.RadioItem>
					) ) }
				</Menu.RadioGroup>
			</Menu.Popup>
		</Menu.SubmenuRoot>
	);
}
