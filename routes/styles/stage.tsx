import { lazy, Suspense } from '@wordpress/element';
import { loadEditorAssets } from '@wordpress/lazy-editor';

// Reads `wp.editor` when it loads, so it is loaded once the editor assets are.
const EditorStage = lazy( () =>
	loadEditorAssets()
		.then( () => import( './editor-stage' ) )
		.then( ( module ) => ( { default: module.stage } ) )
);

function Stage() {
	return (
		<Suspense fallback={ null }>
			<EditorStage />
		</Suspense>
	);
}

export const stage = Stage;
