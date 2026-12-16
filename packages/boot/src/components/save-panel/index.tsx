import { useState } from '@wordpress/element';
import SavePanelModal from './modal';
import useSaveShortcut from './use-save-shortcut';

export default function SavePanel() {
	const [ isOpen, setIsOpen ] = useState< boolean >( false );
	useSaveShortcut( {
		openSavePanel: () => setIsOpen( true ),
	} );
	if ( ! isOpen ) {
		return false;
	}
	return <SavePanelModal onClose={ () => setIsOpen( false ) } />;
}
