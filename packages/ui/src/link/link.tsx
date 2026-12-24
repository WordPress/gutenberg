import { useRender, mergeProps } from '@base-ui/react';
import clsx from 'clsx';
import { forwardRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { type LinkProps } from './types';
import resetStyles from '../utils/css/resets.module.css';
import focusStyles from '../utils/css/focus.module.scss';
import styles from './style.module.css';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import {
	getOpensInNewTab,
	hasExplicitName,
	useNewTabDescription,
} from '../utils/new-tab';

/**
 * A styled anchor element with support for semantic color tones and an
 * unstyled escape hatch.
 *
 * See the [Usage Guidelines](https://wordpress.github.io/gutenberg/?path=/docs/design-system-components-button-usage-guidelines--docs)
 * for when to use `Button`, `IconButton`, `Link`, or `ButtonLink`.
 *
 * Pass `target`, `title`, and the `aria-*` props to `Link`, not to the `render`
 * element, so that the link can combine them with the new-tab notice. A
 * `render` function must forward the `aria-describedby` and `children` it
 * receives.
 */
export const Link = forwardRef< HTMLAnchorElement, LinkProps >(
	function UnforwardedLink(
		{
			children,
			variant = 'default',
			tone = 'brand',
			openInNewTab = false,
			target,
			render,
			className,
			'aria-describedby': ariaDescribedBy,
			...props
		},
		ref
	) {
		const shouldShowNewTabIndicator = getOpensInNewTab(
			target,
			openInNewTab
		);
		const isNewTabDescribed =
			shouldShowNewTabIndicator && hasExplicitName( props );
		const newTabDescription = useNewTabDescription( {
			isDescribed: isNewTabDescribed,
			'aria-describedby': ariaDescribedBy,
			'aria-description': ( props as { 'aria-description'?: string } )[
				'aria-description'
			],
			title: props.title,
		} );
		const element = useRender( {
			render,
			defaultTagName: 'a',
			ref,
			props: mergeProps< 'a' >( props, {
				className: clsx(
					defenseStyles.a,
					resetStyles[ 'box-sizing' ],
					focusStyles[ 'outset-ring--focus-except-active' ],
					variant !== 'unstyled' && styles.link,
					variant !== 'unstyled' &&
						shouldShowNewTabIndicator &&
						styles[ 'link-with-icon' ],
					variant !== 'unstyled' && styles[ `is-${ tone }` ],
					variant === 'unstyled' && styles[ 'is-unstyled' ],
					className
				),
				target: target ?? ( openInNewTab ? '_blank' : undefined ),
				'aria-describedby': newTabDescription[ 'aria-describedby' ],
				children: (
					<>
						{ shouldShowNewTabIndicator &&
						variant !== 'unstyled' ? (
							<span className={ styles[ 'link-contents' ] }>
								{ children }
							</span>
						) : (
							children
						) }
						{ shouldShowNewTabIndicator && (
							<span
								className={ clsx(
									defenseStyles.span,
									styles[ 'link-icon' ]
								) }
								aria-hidden={ isNewTabDescribed || undefined }
								role="img"
								aria-label={
									/* translators: accessibility text */
									__( '(opens in a new tab)' )
								}
							/>
						) }
						{ newTabDescription.notice }
					</>
				),
			} ),
		} );

		return element;
	}
);
