import clsx from 'clsx';
import { __experimentalVStack as VStack } from '@wordpress/components';
import type { ReactNode } from 'react';

function PostPanelSection( {
	className,
	children,
}: {
	className?: string;
	children?: ReactNode;
} ) {
	return (
		<VStack className={ clsx( 'editor-post-panel__section', className ) }>
			{ children }
		</VStack>
	);
}

export default PostPanelSection;
