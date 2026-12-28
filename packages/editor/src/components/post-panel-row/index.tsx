import clsx from 'clsx';
import { __experimentalHStack as HStack } from '@wordpress/components';
import { forwardRef } from '@wordpress/element';
import type { ReactNode } from 'react';

const PostPanelRow = forwardRef<
	HTMLDivElement,
	{
		className?: string;
		label?: ReactNode;
		children?: ReactNode;
	}
>( ( { className, label, children }, ref ) => {
	return (
		<HStack
			className={ clsx( 'editor-post-panel__row', className ) }
			ref={ ref }
		>
			{ label && (
				<div className="editor-post-panel__row-label">{ label }</div>
			) }
			<div className="editor-post-panel__row-control">{ children }</div>
		</HStack>
	);
} );

export default PostPanelRow;
