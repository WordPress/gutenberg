import { __ } from '@wordpress/i18n';
import { help } from '@wordpress/icons';
import {
	Badge,
	Icon,
	// eslint-disable-next-line @wordpress/use-recommended-components
	Popover,
	Stack,
	VisuallyHidden,
} from '@wordpress/ui';
import type { FieldsScriptParts } from '../../types';
import styles from './style.module.css';

type TemplateWithStatus = { is_active?: boolean };

/**
 * An "Inactive" badge, with a help popover saying what it means.
 */
function InactiveBadge() {
	return (
		<Stack direction="row" align="center" gap="xs">
			<Badge>{ __( 'Inactive' ) }</Badge>
			<Popover.Root>
				<Popover.Trigger
					openOnHover
					delay={ 200 }
					closeDelay={ 200 }
					aria-label={ __( 'What does inactive mean?' ) }
					className={ styles.help }
				>
					<Icon icon={ help } size={ 20 } />
				</Popover.Trigger>
				<Popover.Popup>
					<Popover.Arrow />
					<VisuallyHidden render={ <Popover.Title /> }>
						{ __( 'Inactive' ) }
					</VisuallyHidden>
					<Popover.Description>
						{ __(
							'This template is not used on your site. The next template of the template hierarchy is used instead. Activate it to use it again.'
						) }
					</Popover.Description>
				</Popover.Popup>
			</Popover.Root>
		</Stack>
	);
}

/**
 * The JavaScript parts of the template status field; its data is in
 * `field.php`. Only the inactive templates show a badge.
 */
export const fieldExtensions: FieldsScriptParts< TemplateWithStatus >[ string ] =
	{
		render: ( { item } ) =>
			item.is_active === false ? <InactiveBadge /> : null,
	};
