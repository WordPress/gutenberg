import { MenuItem } from '@wordpress/components';
import { check } from '@wordpress/icons';
import usePreferenceToggle from '../../hooks/use-preference-toggle';

type PreferenceToggleMenuItemProps = {
	scope: string;
	name: string;
	label: string;
	info?: string;
	messageActivated?: string;
	messageDeactivated?: string;
	shortcut?: string | { display: string; ariaLabel: string };
	handleToggling?: boolean;
	onToggle?: () => void;
	disabled?: boolean;
};
export default function PreferenceToggleMenuItem( {
	scope,
	name,
	label,
	info,
	messageActivated,
	messageDeactivated,
	shortcut,
	handleToggling = true,
	onToggle,
	disabled = false,
}: PreferenceToggleMenuItemProps ) {
	const { isActive, toggle } = usePreferenceToggle( {
		scope,
		name,
		label,
		messageActivated,
		messageDeactivated,
		toggle: handleToggling ? undefined : () => onToggle?.(),
	} );

	return (
		<MenuItem
			icon={ isActive ? check : null }
			isSelected={ isActive }
			onClick={ () => {
				if ( handleToggling ) {
					onToggle?.();
				}
				toggle();
			} }
			role="menuitemcheckbox"
			info={ info }
			shortcut={ shortcut }
			disabled={ disabled }
		>
			{ label }
		</MenuItem>
	);
}
