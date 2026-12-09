import { useRender, mergeProps } from '@base-ui/react';
import clsx from 'clsx';
import { forwardRef, useId } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { type LinkProps } from './types';
import resetStyles from '../utils/css/resets.module.css';
import focusStyles from '../utils/css/focus.module.scss';
import styles from './style.module.css';
import defenseStyles from '../utils/css/global-css-defense.module.css';

/**
 * Whether a link with these props opens in a new tab. An explicit `target`
 * wins over `openInNewTab`: `"_blank"` always opens a new tab, and the
 * keywords for an existing browsing context never do. A named target opens
 * a new tab only when no browsing context has that name yet, so
 * `openInNewTab` decides.
 */
function getOpensInNewTab(
	target: LinkProps[ 'target' ],
	openInNewTab: boolean
) {
	if ( /^_blank$/i.test( target ?? '' ) ) {
		return true;
	}
	if ( /^_(self|parent|top)$/i.test( target ?? '' ) ) {
		return false;
	}
	return openInNewTab;
}

/**
 * A styled anchor element with support for semantic color tones and an
 * unstyled escape hatch.
 *
 * See the [Usage Guidelines](https://wordpress.github.io/gutenberg/?path=/docs/design-system-components-button-usage-guidelines--docs)
 * for when to use `Button`, `IconButton`, `Link`, or `ButtonLink`.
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
		const newTabNoticeId = useId();
		// An explicit name replaces the content of the link, and the notice
		// with it. The notice then describes the link instead.
		const shouldDescribeNewTab =
			shouldShowNewTabIndicator &&
			!! (
				props[ 'aria-label' ]?.trim() ||
				props[ 'aria-labelledby' ]?.trim()
			);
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
				'aria-describedby':
					[ ariaDescribedBy, shouldDescribeNewTab && newTabNoticeId ]
						.filter( Boolean )
						.join( ' ' ) || undefined,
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
								className={ styles[ 'link-icon' ] }
								role="img"
								aria-label={
									/* translators: accessibility text */
									__( '(opens in a new tab)' )
								}
							/>
						) }
						{ shouldDescribeNewTab && (
							// Hidden, so that it is read only as the
							// description that references it.
							<span id={ newTabNoticeId } hidden>
								{
									/* translators: accessibility text */
									__( '(opens in a new tab)' )
								}
							</span>
						) }
					</>
				),
			} ),
		} );

		return element;
	}
);
