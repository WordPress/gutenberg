import { Button as WCButton } from '@wordpress/components';
import { link, linkOff } from '@wordpress/icons';
import { __ } from '@wordpress/i18n';
import type { BorderRadiusLinkedButtonProps } from './types';

export default function LinkedButton( {
	isLinked,
	...props
}: BorderRadiusLinkedButtonProps ) {
	const label = isLinked ? __( 'Unlink radii' ) : __( 'Link radii' );

	return (
		<WCButton
			{ ...props }
			className="components-border-radius-control__linked-button"
			size="small"
			icon={ isLinked ? link : linkOff }
			iconSize={ 24 }
			label={ label }
		/>
	);
}
