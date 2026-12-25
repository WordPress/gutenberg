import { Popover as WCPopover } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { isRTL } from '@wordpress/i18n';
import BlockPreview from '../block-preview';
import type { PreviewBlockPopoverProps } from './types';

export default function PreviewBlockPopover( {
	blocks,
	placement,
	offset = 16,
	anchor,
}: PreviewBlockPopoverProps ) {
	const isMobile = useViewportMatch( 'medium', '<' );
	const resolvedPlacement =
		placement ?? ( isRTL() ? 'left-start' : 'right-start' );

	if ( isMobile ) {
		return null;
	}

	return (
		<div className="block-editor-block-switcher__popover-preview-container">
			<WCPopover
				className="block-editor-block-switcher__popover-preview"
				placement={ resolvedPlacement }
				focusOnMount={ false }
				offset={ offset }
				anchor={ anchor }
			>
				<div className="block-editor-block-switcher__preview">
					{ /* 600px is the value of $break-small in base-styles/_breakpoints.scss.
						We set the viewport width to 601px to make sure that the media-text 
						block which uses this breakpoint has the correct padding. */ }
					<BlockPreview viewportWidth={ 601 } blocks={ blocks } />
				</div>
			</WCPopover>
		</div>
	);
}
