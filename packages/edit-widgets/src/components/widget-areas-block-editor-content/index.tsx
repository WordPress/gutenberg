import {
	BlockList,
	BlockToolbar,
	BlockTools,
	BlockSelectionClearer,
	WritingFlow,
	__unstableEditorStyles as EditorStyles,
} from '@wordpress/block-editor';
import { useViewportMatch } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import { useMemo, useRef } from '@wordpress/element';
import type { RefObject } from '@wordpress/element';
import { store as preferencesStore } from '@wordpress/preferences';
import Notices from '../notices';
import KeyboardShortcuts from '../keyboard-shortcuts';
import type { LayoutProps } from '../layout/types';

export default function WidgetAreasBlockEditorContent( {
	blockEditorSettings,
}: LayoutProps ) {
	const hasThemeStyles = useSelect(
		( select ) =>
			!! select( preferencesStore ).get(
				'core/edit-widgets',
				'themeStyles'
			),
		[]
	);
	const isLargeViewport = useViewportMatch( 'medium' );
	const contentRef = useRef< HTMLDivElement >(
		undefined
	) as RefObject< HTMLDivElement >;

	const styles = useMemo( () => {
		return hasThemeStyles ? blockEditorSettings.styles : [];
	}, [ blockEditorSettings, hasThemeStyles ] );

	return (
		<div className="edit-widgets-block-editor">
			<Notices />
			{ ! isLargeViewport && <BlockToolbar hideDragHandle /> }
			<BlockTools __unstableContentRef={ contentRef }>
				<KeyboardShortcuts />
				<EditorStyles
					styles={ styles }
					scope=":where(.editor-styles-wrapper)"
				/>
				<BlockSelectionClearer>
					<WritingFlow ref={ contentRef }>
						<BlockList className="edit-widgets-main-block-list" />
					</WritingFlow>
				</BlockSelectionClearer>
			</BlockTools>
		</div>
	);
}
