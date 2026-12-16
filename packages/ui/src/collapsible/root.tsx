import { Collapsible as _Collapsible } from '@base-ui/react/collapsible';
import { forwardRef } from '@wordpress/element';
import type { RootProps } from './types';

/**
 * A panel that the user can expand and collapse with a button.
 *
 * `Collapsible.Root` groups the `Collapsible.Trigger` button and the
 * `Collapsible.Panel` that it controls.
 */
export const Root = forwardRef< HTMLDivElement, RootProps >(
	function CollapsibleRoot( props, forwardedRef ) {
		return <_Collapsible.Root ref={ forwardedRef } { ...props } />;
	}
);
