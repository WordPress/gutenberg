import { lazy, Suspense } from '@wordpress/element';
import { loadEditorAssets } from '@wordpress/lazy-editor';

// Reads `wp.editor` when it loads, so it is loaded once the editor assets are.
const EditorCanvas = lazy( () =>
	loadEditorAssets()
		.then( () => import( './editor-canvas' ) )
		.then( ( module ) => ( { default: module.canvas } ) )
);

function Canvas() {
	return (
		<Suspense fallback={ null }>
			<EditorCanvas />
		</Suspense>
	);
}

export const canvas = Canvas;
