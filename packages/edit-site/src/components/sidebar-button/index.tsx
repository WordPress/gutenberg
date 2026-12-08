import clsx from 'clsx';
import { Button } from '@wordpress/components';
import type { ComponentProps } from 'react';

export default function SidebarButton(
	props: ComponentProps< typeof Button >
) {
	return (
		<Button
			size="compact"
			{ ...props }
			className={ clsx( 'edit-site-sidebar-button', props.className ) }
		/>
	);
}
