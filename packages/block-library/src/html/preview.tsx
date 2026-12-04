import { useMemo } from '@wordpress/element';
import {
	transformStyles,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { privateApis as componentsPrivateApis } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { unlock } from '../lock-unlock';
import type { HTMLEditPreviewProps } from './types';

const { PrivateSandBox } = unlock( componentsPrivateApis );

// Default styles used to unset some of the styles
// that might be inherited from the editor style.
const DEFAULT_STYLES = `
	html,body,:root {
		margin: 0 !important;
		padding: 0 !important;
		overflow: visible !important;
		min-height: auto !important;
	}
`;

export default function HTMLEditPreview( {
	content,
	isSelected,
}: HTMLEditPreviewProps ) {
	const settingStyles = useSelect(
		( select ) => select( blockEditorStore ).getSettings().styles,
		[]
	);

	const styles = useMemo(
		() => [
			DEFAULT_STYLES,
			...transformStyles(
				(
					( settingStyles as Array< { css: string } > | undefined ) ??
					[]
				).filter( ( style ) => style.css )
			),
		],
		[ settingStyles ]
	);

	return (
		<>
			<PrivateSandBox
				html={ content }
				styles={ styles as string[] }
				title={ __( 'Custom HTML Preview' ) }
				tabIndex={ -1 }
				// The preview's height is set by its pane in the modal, so
				// content sized with viewport units can't make it grow.
				preserveViewportUnits
			/>
			{ /*
				An overlay is added when the block is not selected in order to register click events.
				Some browsers do not bubble up the clicks from the sandboxed iframe, which makes it
				difficult to reselect the block.
			*/ }
			{ ! isSelected && (
				<div className="block-library-html__preview-overlay"></div>
			) }
		</>
	);
}
