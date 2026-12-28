import { useEffect, useState } from '@wordpress/element';
import { useDispatch } from '@wordpress/data';
import {
	BlockEditorProvider,
	BlockCanvas,
	store as blockEditorStore,
	BlockList,
} from '@wordpress/block-editor';
import { __dangerousOptInToUnstableAPIsOnlyForCoreModules } from '@wordpress/private-apis';
import { parse } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { pattern } from './pattern';
import { contentStyles } from '../editor-styles';
import type { EditorZoomOutProps } from '../types';

// Temporary hack to access private APIs before stabilizing zoom level.
const { unlock } = __dangerousOptInToUnstableAPIsOnlyForCoreModules(
	'I acknowledge private features are not for use in themes or plugins and doing so will break in the next version of WordPress.',
	'@wordpress/edit-site'
);

function EnableZoomOut( {
	zoomLevel,
}: Pick< EditorZoomOutProps, 'zoomLevel' > ) {
	const { setZoomLevel } = unlock( useDispatch( blockEditorStore ) );

	useEffect( () => {
		setZoomLevel( zoomLevel ? zoomLevel / 100 : 'auto-scaled' );
	}, [ setZoomLevel, zoomLevel ] );

	return null;
}

export default function EditorZoomOut( {
	zoomLevel,
	direction = 'ltr',
}: EditorZoomOutProps ) {
	const [ blocks, updateBlocks ] = useState< Block[] >( [] );

	useEffect( () => {
		updateBlocks( parse( pattern ) );
	}, [] );

	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<div
			className="editor-zoom-out"
			onKeyDown={ ( event ) => event.stopPropagation() }
			style={ { border: '1px solid gray' } }
		>
			<BlockEditorProvider
				value={ blocks }
				onInput={ updateBlocks }
				onChange={ updateBlocks }
			>
				<EnableZoomOut zoomLevel={ zoomLevel } />
				<BlockCanvas
					height="500px"
					styles={ contentStyles[ direction ] }
				>
					<BlockList />
				</BlockCanvas>
			</BlockEditorProvider>
		</div>
	);
}
