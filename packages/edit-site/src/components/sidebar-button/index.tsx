import clsx from 'clsx';
import { Button as WCButton } from '@wordpress/components';
import type { ComponentProps } from 'react';

export default function SidebarButton(
	props: ComponentProps< typeof WCButton >
) {
	return (
		<WCButton
			size="compact"
			{ ...props }
			className={ clsx( 'edit-site-sidebar-button', props.className ) }
		/>
	);
}
