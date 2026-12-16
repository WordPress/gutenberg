import { useRef, useEffect } from '@wordpress/element';
import {
	ButtonBlockAppender,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import type { ComponentProps, RefObject } from 'react';

export default function BlockAppender(
	props: ComponentProps< typeof ButtonBlockAppender >
) {
	const ref = useRef< HTMLButtonElement >( undefined );
	const isBlocksListEmpty = useSelect(
		( select ) => select( blockEditorStore ).getBlockCount() === 0
	);

	// Move the focus to the block appender to prevent focus from
	// being lost when emptying the widget area.
	useEffect( () => {
		if ( isBlocksListEmpty && ref.current ) {
			const { ownerDocument } = ref.current;

			if (
				! ownerDocument.activeElement ||
				ownerDocument.activeElement === ownerDocument.body
			) {
				ref.current.focus();
			}
		}
	}, [ isBlocksListEmpty ] );

	return (
		<ButtonBlockAppender
			{ ...props }
			ref={ ref as RefObject< HTMLButtonElement > }
		/>
	);
}
