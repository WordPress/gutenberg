export interface FreeformAttributes extends Record< string, unknown > {
	/**
	 * Raw HTML content of the classic block.
	 */
	content?: string;
}

export interface ModalAuxiliaryActionsProps {
	onClick: () => void;
	isModalFullScreen: boolean;
}

export interface ConvertToBlocksButtonProps {
	clientId: string;
}

export interface TinyMCEEditor {
	on: ( event: string, callback: () => void ) => void;
	getDoc: () => Document;
	getContainer: () => HTMLElement;
}

export interface ClassicEditProps extends React.TextareaHTMLAttributes< HTMLTextAreaElement > {
	id: string;
}

export interface ModalEditProps {
	clientId: string;
	content?: string;
	onClose: () => void;
	onChange: ( content: string ) => void;
}

declare global {
	interface Window {
		wpEditorL10n?: {
			tinymce: {
				baseURL: string;
				suffix: string;
				settings: Record< string, unknown >;
			};
		};
		tinymce?: {
			EditorManager: {
				overrideDefaults: ( options: {
					base_url: string;
					suffix: string;
				} ) => void;
			};
		};
		wp: WPGlobal;
	}
	interface WPGlobal {
		oldEditor: {
			initialize: (
				id: string,
				options: Record< string, unknown >
			) => void;
			remove: ( id: string ) => void;
			getContent: ( id: string ) => string;
		};
	}
}
