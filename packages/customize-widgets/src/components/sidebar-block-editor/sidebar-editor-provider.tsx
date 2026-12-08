import { privateApis as blockEditorPrivateApis } from '@wordpress/block-editor';
import useSidebarBlockEditor from './use-sidebar-block-editor';
import useBlocksFocusControl from '../focus-control/use-blocks-focus-control';
import { unlock } from '../../lock-unlock';
import type { SidebarEditorProviderProps } from './types';

const { ExperimentalBlockEditorProvider } = unlock( blockEditorPrivateApis );

export default function SidebarEditorProvider( {
	sidebar,
	settings,
	children,
}: SidebarEditorProviderProps ) {
	const [ blocks, onInput, onChange ] = useSidebarBlockEditor( sidebar );

	useBlocksFocusControl( blocks );

	return (
		<ExperimentalBlockEditorProvider
			value={ blocks }
			onInput={ onInput }
			onChange={ onChange }
			settings={ settings }
			useSubRegistry={ false }
		>
			{ children }
		</ExperimentalBlockEditorProvider>
	);
}
