import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Pending Design System review, see #76135.
	Avatar,
	Stack,
	Tooltip,
} from '@wordpress/ui';
import { __, _x, sprintf } from '@wordpress/i18n';
import {
	dateI18n,
	getSettings as getDateSettings,
	humanTimeDiff,
	getDate,
} from '@wordpress/date';
import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { getAvatarBorderColor } from './utils/display';

export function NoteByline( { avatar, name, date, userId } ) {
	const hasAuthor = !! userId;
	const dateSettings = getDateSettings();
	const {
		currentUserAvatar,
		currentUserName,
		currentUserId,
		dateFormat = dateSettings.formats.date,
	} = useSelect(
		( select ) => {
			const { canUser, getCurrentUser, getEntityRecord } =
				select( coreStore );
			const siteSettings = canUser( 'read', {
				kind: 'root',
				name: 'site',
			} )
				? getEntityRecord( 'root', 'site' )
				: undefined;

			if ( hasAuthor ) {
				return {
					dateFormat: siteSettings?.date_format,
				};
			}

			const userData = getCurrentUser();
			return {
				currentUserAvatar: userData?.avatar_urls?.[ 48 ],
				currentUserName: userData?.name,
				currentUserId: userData?.id,
				dateFormat: siteSettings?.date_format,
			};
		},
		[ hasAuthor ]
	);

	const displayName = name ?? currentUserName;
	const commentDate = getDate( date );
	const commentDateTime = dateI18n( 'c', commentDate );
	const shouldShowHumanTimeDiff =
		Math.floor( ( new Date() - commentDate ) / ( 1000 * 60 * 60 * 24 ) ) <
		30;

	const commentDateText = shouldShowHumanTimeDiff
		? humanTimeDiff( commentDate )
		: dateI18n( dateFormat, commentDate );

	const tooltipText = dateI18n(
		// translators: Use a non-breaking space between 'g:i' and 'a' if appropriate.
		_x( 'F j, Y g:i\xa0a', 'Note date full date format' ),
		commentDate
	);

	// The tooltip is visual only, so the full date is also in the accessible
	// name. The name starts with the visible date unless the full date has it.
	const dateLabel = tooltipText.includes( commentDateText )
		? tooltipText
		: sprintf(
				/* translators: 1: note date as shown, such as "2 hours ago". 2: full note date and time. */
				__( '%1$s, %2$s' ),
				commentDateText,
				tooltipText
			);

	return (
		<>
			<Avatar
				name={ displayName }
				src={ avatar || currentUserAvatar }
				color={ getAvatarBorderColor( userId ?? currentUserId ) }
				active
				aria-hidden="true"
			/>
			<Stack
				direction="column"
				className="editor-collab-sidebar-panel__user-info"
			>
				<span className="editor-collab-sidebar-panel__user-name">
					{ displayName }
				</span>
				{ date && (
					<Tooltip.Root>
						<Tooltip.Trigger
							render={
								<time
									dateTime={ commentDateTime }
									className="editor-collab-sidebar-panel__user-time"
									// Let keyboard users focus the date to open its full-date tooltip.
									tabIndex={ 0 }
									aria-label={ dateLabel }
								>
									{ commentDateText }
								</time>
							}
						/>
						<Tooltip.Popup>{ tooltipText }</Tooltip.Popup>
					</Tooltip.Root>
				) }
			</Stack>
		</>
	);
}
