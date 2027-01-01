import { TextHighlight } from '@wordpress/components';
import { useMemo } from '@wordpress/element';
import { useSelect } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import type { User } from '@wordpress/core-data';

interface AutocompleterUser {
	name: string;
	slug: string;
	avatar_urls?: Partial< User< 'edit' >[ 'avatar_urls' ] >;
}

/**
 * Renders a user label for the autocompleter.
 *
 * @param user        User object.
 * @param filterValue Search term to highlight in the label.
 * @return User label component.
 */
export function getUserLabel( user: AutocompleterUser, filterValue = '' ) {
	const avatar =
		user.avatar_urls && user.avatar_urls[ 24 ] ? (
			<img
				className="editor-autocompleters__user-avatar"
				alt=""
				src={ user.avatar_urls[ 24 ] }
			/>
		) : (
			<span className="editor-autocompleters__no-avatar"></span>
		);

	return (
		<>
			{ avatar }
			<span className="editor-autocompleters__user-name">
				<TextHighlight text={ user.name } highlight={ filterValue } />
			</span>
			<span className="editor-autocompleters__user-slug">
				<TextHighlight text={ user.slug } highlight={ filterValue } />
			</span>
		</>
	);
}

/**
 * A user mentions completer.
 */
export default {
	name: 'users',
	className: 'editor-autocompleters__user',
	triggerPrefix: '@',

	allowContext( before: string ) {
		// Only trigger when the preceding character is not a word character,
		// so typing an email address does not open the mention popup, while
		// mentions still work at the start of a line or after spaces and
		// punctuation such as an opening parenthesis.
		return /\B$/.test( before );
	},

	useItems( filterValue: string ) {
		const users = useSelect(
			( select ) => {
				const { getUsers } = select( coreStore );
				return getUsers( {
					context: 'view',
					search: filterValue,
				} ) as AutocompleterUser[] | null;
			},
			[ filterValue ]
		);

		const options = useMemo(
			() =>
				users
					? users.map( ( user ) => ( {
							key: `user-${ user.slug }`,
							value: user,
							label: getUserLabel( user, filterValue ),
						} ) )
					: [],
			[ users, filterValue ]
		);

		return [ options ];
	},

	getOptionCompletion( user: AutocompleterUser ) {
		return `@${ user.slug }`;
	},
};
