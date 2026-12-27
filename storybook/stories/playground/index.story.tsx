import type { StoryFn } from '@storybook/react-vite';
import { registerCoreBlocks } from '@wordpress/block-library';
import { getBlockType } from '@wordpress/blocks';
import EditorFullPage from './fullpage';
import EditorBox from './box';
import EditorWithUndoRedo from './with-undo-redo';
import EditorZoomOut from './zoom-out';

// Another story may have registered the core blocks already.
if ( ! getBlockType( 'core/paragraph' ) ) {
	registerCoreBlocks();
}

export default {
	title: 'Playground/Block Editor',
	parameters: {
		sourceLink: 'storybook/stories/playground',
	},
};

export const _default: StoryFn = ( _args, { globals } ) => {
	return <EditorFullPage direction={ globals.direction } />;
};

_default.parameters = {
	sourceLink: 'storybook/stories/playground/fullpage/index.tsx',
};

export const Box: StoryFn = ( _args, { globals } ) => {
	return <EditorBox direction={ globals.direction } />;
};

Box.parameters = {
	sourceLink: 'storybook/stories/playground/box/index.tsx',
};

export const UndoRedo: StoryFn = ( _args, { globals } ) => {
	return <EditorWithUndoRedo direction={ globals.direction } />;
};

UndoRedo.parameters = {
	sourceLink: 'storybook/stories/playground/with-undo-redo/index.tsx',
};

export const ZoomOut: StoryFn = ( props, { globals } ) => {
	return <EditorZoomOut { ...props } direction={ globals.direction } />;
};

ZoomOut.parameters = {
	sourceLink: 'storybook/stories/playground/zoom-out/index.tsx',
};
ZoomOut.argTypes = {
	zoomLevel: { control: { type: 'range', min: 10, max: 100, step: 5 } },
};
