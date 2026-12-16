import clsx from 'clsx';
import { __unstableMotion as motion } from '@wordpress/components';
import type { ReactNode } from 'react';
import { isRTL } from '@wordpress/i18n';
import BackButton, { useHasBackButton } from './back-button';

const toolbarVariations = {
	distractionFreeDisabled: { y: '-50px' },
	distractionFreeHover: { y: 0 },
	distractionFreeHidden: { y: '-50px' },
	visible: { y: 0 },
	hidden: { y: 0 },
};

/**
 * Header skeleton component providing the common layout structure.
 *
 * @param props           Component props.
 * @param props.className Additional class name.
 * @param props.toolbar   Content for the left toolbar area.
 * @param props.center    Content for the center area.
 * @param props.settings  Content for the right settings area.
 * @return The header skeleton component.
 */
export default function HeaderSkeleton( {
	className,
	toolbar,
	center,
	settings,
}: {
	className?: string;
	toolbar?: ReactNode;
	center?: ReactNode;
	settings?: ReactNode;
} ) {
	const hasBackButton = useHasBackButton();
	const backButtonHiddenX = isRTL() ? '100%' : '-100%';

	/*
	 * The edit-post-header classname is only kept for backward compatibility
	 * as some plugins might be relying on its presence.
	 */
	return (
		<div className={ clsx( 'editor-header edit-post-header', className ) }>
			{ hasBackButton && (
				<motion.div
					className="editor-header__back-button"
					variants={ {
						distractionFreeDisabled: { x: backButtonHiddenX },
						distractionFreeHover: { x: 0 },
						distractionFreeHidden: { x: backButtonHiddenX },
						visible: { x: 0 },
						hidden: { x: 0 },
					} }
					transition={ { type: 'tween' } }
				>
					<BackButton.Slot />
				</motion.div>
			) }
			<motion.div
				variants={ toolbarVariations }
				className="editor-header__toolbar"
				transition={ { type: 'tween' } }
			>
				{ toolbar }
			</motion.div>
			{ center && (
				<motion.div
					variants={ toolbarVariations }
					className="editor-header__center"
					transition={ { type: 'tween' } }
				>
					{ center }
				</motion.div>
			) }
			<motion.div
				variants={ toolbarVariations }
				transition={ { type: 'tween' } }
				className="editor-header__settings"
			>
				{ settings }
			</motion.div>
		</div>
	);
}
