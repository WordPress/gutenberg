// Components
export { MediaEditorProvider } from './components/media-editor-provider';
export { default as MediaPreview } from './components/media-preview';
export { default as MediaForm } from './components/media-form';

// Mounts the modal on pages without a React tree of their own. Public so that
// an inline script enqueued by PHP can call it.
export { initializeMediaEditorModal } from './components/media-editor-modal-mount';

// Types
export type {
	Media,
	MediaEditorProviderProps,
} from './components/media-editor-provider';
export type { MediaPreviewProps } from './components/media-preview';
export type { MediaFormProps } from './components/media-form';

// Re-export commonly used dataviews types for convenience
export type { Field, Form } from '@wordpress/dataviews';

// Private APIs (experimental — not for use outside of core packages).
export { privateApis } from './private-apis';
