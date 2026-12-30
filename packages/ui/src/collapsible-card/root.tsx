import { forwardRef } from '@wordpress/element';
import * as Card from '../card';
import * as Collapsible from '../collapsible';
import type { RootProps } from './types';

/**
 * A card that can be expanded and collapsed. When collapsed, only the
 * header is visible.
 */
export const Root = forwardRef< HTMLDivElement, RootProps >(
	function CollapsibleCardRoot( { render, ...restProps }, ref ) {
		return (
			<Collapsible.Root
				ref={ ref }
				render={ <Card.Root render={ render } /> }
				{ ...restProps }
			/>
		);
	}
);
