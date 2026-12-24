import { ToolbarButton, ToolbarGroup } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '../../store';
import { unlock } from '../../lock-unlock';
import useContentOnlySectionEdit from '../../hooks/use-content-only-section-edit';
import type { ClientIdProps } from './types';

export default function EditSectionButton( { clientId }: ClientIdProps ) {
	const {
		isSectionBlock,
		isEditingContentOnlySection,
		editContentOnlySection,
		stopEditingContentOnlySection,
	} = useContentOnlySectionEdit( clientId );

	// A global element, such as a template part, opens from the button laid
	// over it and closes from Done in the bar above it. Its toolbar offers
	// neither, so there is one way in and one way out.
	const isGlobal = useSelect(
		( select ) =>
			!! clientId &&
			unlock( select( blockEditorStore ) ).isSyncedBlock( clientId ),
		[ clientId ]
	);
	const isGlobalBeingEdited = useSelect(
		( select ) =>
			!! clientId &&
			unlock( select( blockEditorStore ) ).getIsolatedSection() ===
				clientId,
		[ clientId ]
	);

	// Note: isSectionBlock returns false while the section is being edited,
	// so we also check isEditingContentOnlySection to show the way back out.
	if (
		! clientId ||
		( ! isSectionBlock && ! isEditingContentOnlySection ) ||
		isGlobal ||
		isGlobalBeingEdited
	) {
		return null;
	}

	const isEditing = isEditingContentOnlySection;

	const label = isEditing
		? /* translators: Button label to leave pattern editing mode. */
			__( 'Exit pattern' )
		: /* translators: Button label to enter pattern editing mode. */
			__( 'Edit pattern' );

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
