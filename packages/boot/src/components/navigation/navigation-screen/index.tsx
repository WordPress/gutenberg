import type { ReactNode } from 'react';
import {
	__experimentalHeading as Heading,
	__unstableMotion as motion,
	__unstableAnimatePresence as AnimatePresence,
	Button as WCButton,
	__experimentalHStack as HStack,
} from '@wordpress/components';
import { isRTL, __ } from '@wordpress/i18n';
import { chevronRight, chevronLeft } from '@wordpress/icons';
import { useEffect, useRef } from '@wordpress/element';
import { useReducedMotion } from '@wordpress/compose';
import styles from './style.module.scss';

const ANIMATION_DURATION = 0.3;
const slideVariants = {
	initial: ( direction: 'forward' | 'backward' ) => ( {
		x: ( direction === 'forward' ? 100 : -100 ) * ( isRTL() ? -1 : 1 ),
		opacity: 0,
	} ),
	animate: {
		x: 0,
		opacity: 1,
	},
	exit: ( direction: 'forward' | 'backward' ) => ( {
		x: ( direction === 'forward' ? 100 : -100 ) * ( isRTL() ? -1 : 1 ),
		opacity: 0,
	} ),
};

/**
 * The screen title. It can take focus without being in the tab order, so a
 * navigation can move focus to it and screen readers announce the new screen.
 *
 * @param props              Component props.
 * @param props.children     The title text.
 * @param props.focusOnMount Whether to move focus to the title when it mounts.
 */
function ScreenTitle( {
	children,
	focusOnMount,
}: {
	children: ReactNode;
	focusOnMount?: boolean;
} ) {
	const ref = useRef< HTMLHeadingElement >( null );

	// Each screen mounts its own title, so this runs once per navigation.
	useEffect( () => {
		if ( focusOnMount ) {
			ref.current?.focus();
		}
	}, [ focusOnMount ] );

	return (
		<Heading
			ref={ ref }
			tabIndex={ -1 }
			className={ styles.title }
			level={ 1 }
			size="15px"
		>
			{ children }
		</Heading>
	);
}

export default function NavigationScreen( {
	isRoot,
	title,
	actions,
	content,
	description,
	animationDirection,
	backMenuItem,
	navigationKey,
	focusTitleOnMount,
	onNavigate,
}: {
	isRoot?: boolean;
	title: string;
	actions?: ReactNode;
	content: ReactNode;
	description?: ReactNode;
	backMenuItem?: string;
	animationDirection?: 'forward' | 'backward';
	navigationKey?: string;
	/**
	 * Whether to move focus to the title of the screen that mounts for
	 * `navigationKey`.
	 */
	focusTitleOnMount?: boolean;
	onNavigate: ( {
		id,
		direction,
	}: {
		id?: string;
		direction: 'forward' | 'backward';
	} ) => void;
} ) {
	const icon = isRTL() ? chevronRight : chevronLeft;
	const disableMotion = useReducedMotion();

	const handleBackClick = ( e: React.MouseEvent ) => {
		e.preventDefault();
		onNavigate( { id: backMenuItem, direction: 'backward' } );
	};

	return (
		<div
			className={ styles.screen }
			style={ {
				overflow: 'hidden',
				position: 'relative',
				display: 'grid',
				gridTemplateColumns: '1fr',
				gridTemplateRows: '1fr',
			} }
		>
			<AnimatePresence initial={ false }>
				<motion.div
					key={ navigationKey }
					custom={ animationDirection }
					variants={ slideVariants }
					initial="initial"
					animate="animate"
					exit="exit"
					transition={ {
						type: 'tween',
						duration: disableMotion ? 0 : ANIMATION_DURATION,
						ease: [ 0.33, 0, 0, 1 ],
					} }
					style={ {
						width: '100%',
						gridColumn: '1',
						gridRow: '1',
					} }
				>
					<HStack spacing={ 2 } className={ styles[ 'title-icon' ] }>
						{ ! isRoot && (
							<WCButton
								icon={ icon }
								onClick={ handleBackClick }
								label={ __( 'Back' ) }
								size="small"
								variant="tertiary"
							/>
						) }
						<ScreenTitle focusOnMount={ focusTitleOnMount }>
							{ title }
						</ScreenTitle>
						{ actions && (
							<div className={ styles.actions }>{ actions }</div>
						) }
					</HStack>

					{ description && <div>{ description }</div> }

					{ content }
				</motion.div>
			</AnimatePresence>
		</div>
	);
}
