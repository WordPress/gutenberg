import { Fragment } from '@wordpress/element';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { settings } from '@wordpress/icons';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of the new Menu, pending WordPress/gutenberg#76135.
	Menu,
} from '@wordpress/ui';

export type SettingsMenuOption = {
	value: string;
	label: string;
	/**
	 * An option that doesn't apply to what the other groups have selected. It
	 * stays in its place, so the menu reads the same whatever is selected.
	 */
	disabled?: boolean;
};

export type SettingsMenuGroup = {
	/**
	 * What the group chooses, such as "Source".
	 */
	label: string;
	/**
	 * Every option is a choice of its own, "All" included. A group with fewer
	 * than two is left out, since there is nothing to switch between.
	 */
	options: SettingsMenuOption[];
	/**
	 * The value of the selected option.
	 */
	value?: string;
	onChange: ( value: string ) => void;
};

/**
 * The settings button beside the search of an inserter tab. It opens a menu
 * that sets what the tab lists and searches, one group of choices per
 * setting. The Patterns and Media tabs share it, so they browse alike.
 *
 * It renders nothing when no group offers a choice.
 */
export default function SettingsMenu( {
	groups,
}: {
	groups: SettingsMenuGroup[];
} ) {
	const visibleGroups = groups.filter(
		( { options } ) => options.length > 1
	);
	if ( ! visibleGroups.length ) {
		return null;
	}

	return (
		<Menu.Root>
			<Menu.Trigger
				render={
					<Button
						__next40pxDefaultSize
						icon={ settings }
						label={ __( 'Search settings' ) }
					/>
				}
			/>
			<Menu.Popup positioner={ <Menu.Positioner align="end" /> }>
				{ visibleGroups.map( ( group, index ) => (
					<Fragment key={ group.label }>
						{ index > 0 && <Menu.Separator /> }
						<Menu.RadioGroup
							value={ group.value ?? '' }
							onValueChange={ ( nextValue: string ) =>
								group.onChange( nextValue )
							}
						>
							<Menu.GroupLabel>{ group.label }</Menu.GroupLabel>
							{ group.options.map( ( option ) => (
								<Menu.RadioItem
									key={ option.value }
									value={ option.value }
									disabled={ option.disabled }
									closeOnClick
								>
									<Menu.ItemLabel>
										{ option.label }
									</Menu.ItemLabel>
								</Menu.RadioItem>
							) ) }
						</Menu.RadioGroup>
					</Fragment>
				) ) }
			</Menu.Popup>
		</Menu.Root>
	);
}
