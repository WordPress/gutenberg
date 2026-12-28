import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Pending Design System review, see #76135.
	Avatar,
	Stack,
	Tooltip,
} from '@wordpress/ui';
import { _x } from '@wordpress/i18n';
import { useInstanceId } from '@wordpress/compose';
import {
	dateI18n,
	getSettings as getDateSettings,
	humanTimeDiff,
	getDate,
} from '@wordpress/date';
import { store as coreStore } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { getAvatarBorderColor } from './utils/display';

/**
 * Formats a note's date in full, with its time.
 *
 * @param date Note date, in the site time zone.
 * @return The formatted date.
 */
export function getFullDateText( date?: string | null ) {
	return dateI18n(
		// translators: Use a non-breaking space between 'g:i' and 'a' if appropriate.
		_x( 'F j, Y g:i\xa0a', 'Note date full date format' ),
		getDate( date )
	);
}

export function NoteByline( {
	avatar,
	name,
	date,
	userId,
	hasDateTooltip = true,
}: {
	avatar?: string;
	name?: string;
	date?: string | null;
	userId?: number;
	/**
	 * False when the byline sits inside a button, which can't hold a focusable
	 * date. The button gives the full date instead.
	 */
	hasDateTooltip?: boolean;
} ) {
	const hasAuthor = !! userId;
	const fullDateId = useInstanceId( NoteByline, 'note-full-date' );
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
					dateFormat: (
						siteSettings as { date_format?: string } | undefined
					 )?.date_format,
				};
			}

			const userData = getCurrentUser();
			return {
				currentUserAvatar: userData?.avatar_urls?.[ 48 ],
				currentUserName: userData?.name,
				currentUserId: userData?.id,
				dateFormat: (
					siteSettings as { date_format?: string } | undefined
				 )?.date_format,
			};
		},
		[ hasAuthor ]
	);

	const displayName = name ?? currentUserName;
	const commentDate = getDate( date );
	const commentDateTime = dateI18n( 'c', commentDate );
	const shouldShowHumanTimeDiff =
		Math.floor(
			( new Date().getTime() - commentDate.getTime() ) /
				( 1000 * 60 * 60 * 24 )
		) < 30;

	const commentDateText = shouldShowHumanTimeDiff
		? humanTimeDiff( commentDate )
		: dateI18n( dateFormat, commentDate );

	const fullDateText = getFullDateText( date );
	const time = (
		<time
			dateTime={ commentDateTime }
			className="editor-collab-sidebar-panel__user-time"
		>
			{ commentDateText }
		</time>
	);

	return (
		<>
			<Avatar
				name={ displayName! }
				src={ avatar || currentUserAvatar }
				color={ getAvatarBorderColor( ( userId ?? currentUserId )! ) }
				active
				aria-hidden="true"
			/>
			<Stack
				direction="column"
				className="editor-collab-sidebar-panel__user-info"
				// Phrasing content: the byline can sit inside a button.
				render={ <span /> }
			>
				<span className="editor-collab-sidebar-panel__user-name">
					{ displayName }
				</span>
				{ date && ! hasDateTooltip && time }
				{ date && hasDateTooltip && (
					<>
						<Tooltip.Root>
							<Tooltip.Trigger
								// Let keyboard users focus the date to open its full-date tooltip.
								tabIndex={ 0 }
								// The tooltip is visual only, so screen readers get the full date as a description.
								aria-describedby={ fullDateId }
								render={ time }
							/>
							<Tooltip.Popup>{ fullDateText }</Tooltip.Popup>
						</Tooltip.Root>
						{ /* Hidden, so only the description reads it, not a reply's name. */ }
						<span id={ fullDateId } hidden>
							{ fullDateText }
						</span>
					</>
				) }
			</Stack>
		</>
	);
}
