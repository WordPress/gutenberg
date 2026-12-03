import clsx from 'clsx';
import { Button as WCButton } from '@wordpress/components';

export default function SidebarButton( props ) {
	return (
		<WCButton
			size="compact"
			{ ...props }
			className={ clsx( 'edit-site-sidebar-button', props.className ) }
		/>
	);
}
