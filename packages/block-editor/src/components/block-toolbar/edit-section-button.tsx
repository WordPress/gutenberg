import { ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { isReusableBlock } from '@wordpress/blocks';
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

/**
 * The way back out of a global element edited in place, named after it.
 *
 * @param area The template part's area.
 * @return The button label.
 */
function getTemplatePartExitLabel( area?: string ) {
	if ( area === 'header' ) {
		return __( 'Exit header' );
	}

	if ( area === 'footer' ) {
		return __( 'Exit footer' );
	}

	return __( 'Exit template part' );
}

export default function EditSectionButton( { clientId }: ClientIdProps ) {
	const {
		isSectionBlock,
		isEditingContentOnlySection,
		editContentOnlySection,
		stopEditingContentOnlySection,
	} = useContentOnlySectionEdit( clientId );

	// Plain values only: an object built here would be new on every call, and
	// `useSelect` would see the result change each time.
	const { blockName, area } = useSelect(
		( select ) => {
			if ( ! clientId ) {
				return { blockName: null, area: undefined };
			}
			const { getBlockName, getBlockAttributes } =
				select( blockEditorStore );
			return {
				blockName: getBlockName( clientId ),
				area: getBlockAttributes( clientId )?.area as
					string | undefined,
			};
		},
		[ clientId ]
	);
	const isTemplatePartBlock = blockName === 'core/template-part';

	// Synced patterns still open in their own editor, so they keep their own
	// "Edit original" button.
	// Note: isSectionBlock returns false while the section is being edited,
	// so we also check isEditingContentOnlySection to show the way back out.
	if (
		! clientId ||
		( ! isSectionBlock && ! isEditingContentOnlySection ) ||
		// Only the block name is read.
		isReusableBlock( blockName ? { name: blockName } : null )
	) {
		return null;
	}

	const isEditing = isEditingContentOnlySection;

	/*
	 * The bar above an isolated element closes it too, but the toolbar keeps
	 * its own way out, in the same button that led in: focus has somewhere to
	 * stay when the element opens, and the exit sits where the entrance was
	 * rather than leaving "Edit navigation" in its place.
	 */
	let label;
	if ( isTemplatePartBlock ) {
		label = isEditing
			? getTemplatePartExitLabel( area )
			: getTemplatePartEditLabel( area );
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
