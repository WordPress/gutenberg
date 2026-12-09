import { useStateWithHistory } from '@wordpress/compose';
import {
	BlockEditorProvider,
	BlockCanvas,
	BlockToolbar,
} from '@wordpress/block-editor';
import { Button as WCButton } from '@wordpress/components';
import { undo as undoIcon, redo as redoIcon } from '@wordpress/icons';
import { contentStyles } from '../editor-styles';
import type { EditorHistoryValue, EditorProps } from '../types';
import styles from './style.module.css';

export default function EditorWithUndoRedo( {
	direction = 'ltr',
}: EditorProps ) {
	const { value, setValue, hasUndo, hasRedo, undo, redo } =
		useStateWithHistory< EditorHistoryValue >( { blocks: [] } );

	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<div
			className={ styles.root }
			onKeyDown={ ( event ) => event.stopPropagation() }
		>
			<BlockEditorProvider
				value={ value.blocks }
				selection={ value.selection }
				onInput={ ( blocks, { selection } ) =>
					setValue( { blocks, selection }, true )
				}
				onChange={ ( blocks, { selection } ) =>
					setValue( { blocks, selection }, false )
				}
				settings={ {
					hasFixedToolbar: true,
				} }
			>
				<div className={ styles.toolbar }>
					<WCButton
						onClick={ undo }
						disabled={ ! hasUndo }
						accessibleWhenDisabled
						icon={ undoIcon }
						label="Undo"
						size="compact"
					/>
					<WCButton
						onClick={ redo }
						disabled={ ! hasRedo }
						accessibleWhenDisabled
						icon={ redoIcon }
						label="Redo"
						size="compact"
					/>
					<BlockToolbar hideDragHandle />
				</div>
				<BlockCanvas
					height="100%"
					styles={ contentStyles[ direction ] }
				/>
			</BlockEditorProvider>
		</div>
	);
}
