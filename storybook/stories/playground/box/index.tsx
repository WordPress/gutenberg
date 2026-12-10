import { useState } from '@wordpress/element';
import {
	BlockEditorProvider,
	BlockCanvas,
	BlockToolbar,
} from '@wordpress/block-editor';
import type { Block } from '@wordpress/blocks';
import { contentStyles } from '../editor-styles';
import type { EditorProps } from '../types';
import styles from './style.module.css';

export default function EditorBox( { direction = 'ltr' }: EditorProps ) {
	const [ blocks, updateBlocks ] = useState< Block[] >( [] );

	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<div
			className={ styles.root }
			onKeyDown={ ( event ) => event.stopPropagation() }
		>
			<BlockEditorProvider
				value={ blocks }
				onInput={ updateBlocks }
				onChange={ updateBlocks }
				settings={ {
					hasFixedToolbar: true,
				} }
			>
				<BlockToolbar hideDragHandle />
				<BlockCanvas
					height="500px"
					styles={ contentStyles[ direction ] }
				/>
			</BlockEditorProvider>
		</div>
	);
}
