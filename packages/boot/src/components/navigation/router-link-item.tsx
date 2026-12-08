import type { ForwardedRef } from 'react';
import { forwardRef } from '@wordpress/element';
import { __experimentalItem as WCItem } from '@wordpress/components';
import { privateApis as routePrivateApis } from '@wordpress/route';
import { unlock } from '../../lock-unlock';
import { splitMenuPath } from './path-matching';

const { createLink } = unlock( routePrivateApis );

function AnchorOnlyItem(
	props: React.ComponentProps< typeof WCItem >,
	forwardedRef: ForwardedRef< HTMLAnchorElement >
) {
	return <WCItem as="a" ref={ forwardedRef } { ...props } />;
}

const LinkItem = createLink( forwardRef( AnchorOnlyItem ) );

interface RouterLinkItemProps extends Omit<
	React.ComponentProps< typeof WCItem >,
	'as'
> {
	/**
	 * The path to navigate to. It may end in a query string, such as
	 * `/styles?preview=stylebook`.
	 */
	to: string;
}

function RouterLinkItem(
	{ to, ...props }: RouterLinkItemProps,
	forwardedRef: ForwardedRef< HTMLAnchorElement >
) {
	const { pathname, search } = splitMenuPath( to );

	return (
		<LinkItem
			ref={ forwardedRef }
			to={ pathname }
			search={ search }
			// The query string only sets where the item lands, so the item
			// stays current when the page changes its query args.
			activeOptions={ { includeSearch: false } }
			{ ...props }
		/>
	);
}

export default forwardRef( RouterLinkItem );
