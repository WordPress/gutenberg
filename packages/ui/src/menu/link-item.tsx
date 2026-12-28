import { Menu as _Menu } from '@base-ui/react/menu';
import clsx from 'clsx';
import { forwardRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import defenseStyles from '../utils/css/global-css-defense.module.css';
import resetStyles from '../utils/css/resets.module.css';
import {
	getOpensInNewTab,
	hasExplicitName,
	useNewTabDescription,
} from '../utils/new-tab';
import styles from './style.module.scss';
import { MenuItemContentContext } from './context';
import { ItemContent, useItemContent } from './item';
import type { LinkItemProps } from './types';

/**
 * Renders a menu item that navigates to a link target.
 *
 * Pass `target`, `title`, and the `aria-*` props to `Menu.LinkItem`, not to
 * the `render` element, so that the item can combine them with the new-tab
 * notice.
 */
const LinkItem = forwardRef< Element, LinkItemProps >( function MenuLinkItem(
	{
		children,
		className,
		openInNewTab = false,
		target,
		prefix,
		shortcut,
		suffix,
		'aria-describedby': ariaDescribedBy,
		'aria-keyshortcuts': ariaKeyShortcuts,
		'aria-label': ariaLabel,
		'aria-labelledby': ariaLabelledBy,
		rel,
		...props
	},
	ref
) {
	const shouldShowNewTabIndicator = getOpensInNewTab( target, openInNewTab );
	const isNewTabDescribed =
		shouldShowNewTabIndicator &&
		hasExplicitName( {
			'aria-label': ariaLabel,
			'aria-labelledby': ariaLabelledBy,
		} );
	const externalLinkIndicator = shouldShowNewTabIndicator ? (
		<span
			className={ styles[ 'external-link-indicator' ] }
			aria-hidden={ isNewTabDescribed || undefined }
			role="img"
			aria-label={
				/* translators: accessibility text */
				__( '(opens in a new tab)' )
			}
		/>
	) : null;
	const {
		contentChildren,
		contentContextValue,
		itemAriaProps,
		shortcutDescriptionId,
	} = useItemContent( children, {
		'aria-describedby': ariaDescribedBy,
		'aria-keyshortcuts': ariaKeyShortcuts,
		'aria-label': ariaLabel,
		'aria-labelledby': ariaLabelledBy,
		labelTrailing: externalLinkIndicator,
		shortcut,
	} );
	const newTabDescription = useNewTabDescription( {
		isDescribed: isNewTabDescribed,
		'aria-describedby': itemAriaProps[ 'aria-describedby' ],
		'aria-description': ( props as { 'aria-description'?: string } )[
			'aria-description'
		],
		title: props.title,
	} );

	return (
		<_Menu.LinkItem
			ref={ ref }
			{ ...props }
			{ ...itemAriaProps }
			aria-describedby={ newTabDescription[ 'aria-describedby' ] }
			rel={ rel }
			target={ target ?? ( openInNewTab ? '_blank' : undefined ) }
			className={ clsx(
				defenseStyles.a,
				resetStyles[ 'box-sizing' ],
				styles.item,
				className
			) }
		>
			<MenuItemContentContext.Provider value={ contentContextValue }>
				<ItemContent
					prefix={ prefix }
					shortcut={ shortcut }
					shortcutDescriptionId={ shortcutDescriptionId }
					suffix={ suffix }
				>
					{ contentChildren }
				</ItemContent>
			</MenuItemContentContext.Provider>
			{ newTabDescription.notice }
		</_Menu.LinkItem>
	);
} );

export { LinkItem };
