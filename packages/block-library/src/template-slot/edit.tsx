import { __ } from '@wordpress/i18n';
import {
	InnerBlocks,
	store as blockEditorStore,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';

type TemplateSlotEditProps = {
	clientId: string;
};

/**
 * Renders what the slot holds: what the template shows when it is rendered on
 * its own.
 *
 * @param props          Component props.
 * @param props.clientId Client ID of the block.
 */
export default function TemplateSlotEdit( {
	clientId,
}: TemplateSlotEditProps ) {
	const hasInnerBlocks = useSelect(
		( select ) => select( blockEditorStore ).getBlockCount( clientId ) > 0,
		[ clientId ]
	);
	const innerBlocksProps = useInnerBlocksProps( useBlockProps(), {
		renderAppender: hasInnerBlocks
			? undefined
			: InnerBlocks.ButtonBlockAppender,
		placeholder: (
			<p className="wp-block-template-slot__placeholder">
				{ __(
					'Templates rendered inside this one go here. Add the blocks to show when it is rendered on its own.'
				) }
			</p>
		),
	} );

	return <div { ...innerBlocksProps } />;
}
