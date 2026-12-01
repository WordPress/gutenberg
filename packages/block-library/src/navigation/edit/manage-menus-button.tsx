import { addQueryArgs } from '@wordpress/url';
import { Button, MenuItem } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import type { ElementType } from 'react';
import type { ManageMenusButtonProps } from '../types';

const ManageMenusButton = ( {
	className = '',
	disabled,
	isMenuItem = false,
}: ManageMenusButtonProps ) => {
	let ComponentName: ElementType = Button;
	if ( isMenuItem ) {
		ComponentName = MenuItem;
	}

	return (
		<ComponentName
			variant="link"
			disabled={ disabled }
			className={ className }
			href={ addQueryArgs( 'edit.php', {
				post_type: 'wp_navigation',
			} ) }
		>
			{ __( 'Manage menus' ) }
		</ComponentName>
	);
};

export default ManageMenusButton;
