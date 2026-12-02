import { ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { isReusableBlock } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { store as blockEditorStore } from '../../store';
import useContentOnlySectionEdit from '../../hooks/use-content-only-section-edit';
import type { ClientIdProps } from './types';

/**
 * What a global element is called, so the button can say which one the user is
 * about to edit rather than leaving them to guess from the canvas.
 *
 * @param area The template part's area.
 * @return The button label.
 */
function getTemplatePartEditLabel( area?: string ) {
	if ( area === 'header' ) {
		return __( 'Edit header' );
	}

	if ( area === 'footer' ) {
		return __( 'Edit footer' );
	}

	return __( 'Edit template part' );
}

export default function EditSectionButton( { clientId }: ClientIdProps ) {
	const {
		isSectionBlock,
		isEditingContentOnlySection,
		editContentOnlySection,
		stopEditingContentOnlySection,
	} = useContentOnlySectionEdit( clientId );

	const { blockType, isTemplatePartBlock, area } = useSelect(
		( select ) => {
			if ( ! clientId ) {
				return { blockType: null, isTemplatePartBlock: false };
			}
			const { getBlockName, getBlockAttributes } =
				select( blockEditorStore );
			const blockName = getBlockName( clientId );
			return {
				blockType: blockName ? { name: blockName } : null,
				isTemplatePartBlock: blockName === 'core/template-part',
				area: getBlockAttributes( clientId )?.area as
					string | undefined,
			};
		},
		[ clientId ]
	);

	// Synced patterns still open in their own editor, so they keep their own
	// "Edit original" button.
	// Note: isSectionBlock returns false while the section is being edited,
	// so we also check isEditingContentOnlySection to show the way back out.
	if (
		! clientId ||
		( ! isSectionBlock && ! isEditingContentOnlySection ) ||
		// Only the block name is read.
		isReusableBlock( blockType as Block | null )
	) {
		return null;
	}

	const isEditing = isEditingContentOnlySection;

	// A template part being edited in place is closed from the bar above it,
	// which offers Done, Cancel and Save, so the toolbar has no way out of its
	// own to offer.
	if ( isTemplatePartBlock && isEditing ) {
		return null;
	}

	let label;
	if ( isTemplatePartBlock ) {
		label = getTemplatePartEditLabel( area );
	} else {
		label = isEditing
			? /* translators: Button label to leave pattern editing mode. */
				__( 'Exit pattern' )
			: /* translators: Button label to enter pattern editing mode. */
				__( 'Edit pattern' );
	}

	const handleClick = () => {
		if ( isEditing ) {
			stopEditingContentOnlySection();
		} else {
			editContentOnlySection( clientId );
		}
	};

	return (
		<ToolbarGroup>
			<ToolbarButton onClick={ handleClick }>{ label }</ToolbarButton>
		</ToolbarGroup>
	);
}
