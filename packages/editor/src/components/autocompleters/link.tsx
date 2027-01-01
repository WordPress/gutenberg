import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';
import { TextHighlight } from '@wordpress/components';
import { Icon, page, post } from '@wordpress/icons';
import { decodeEntities } from '@wordpress/html-entities';

const SHOWN_SUGGESTIONS = 10;

interface SearchOption {
	title: string;
	subtype?: string;
	url: string;
}

/**
 * A link completer for posts and pages.
 */
export default {
	name: 'links',
	className: 'editor-autocompleters__link',
	triggerPrefix: '[[',
	isDebounced: true,
	async options( filterValue: string ) {
		const options = await apiFetch< SearchOption[] >( {
			path: addQueryArgs( '/wp/v2/search', {
				per_page: SHOWN_SUGGESTIONS,
				search: filterValue,
				type: 'post',
			} ),
		} );

		return options.filter( ( option ) => option.title !== '' );
	},
	getOptionKeywords( item: SearchOption ) {
		const expansionWords = item.title.split( /\s+/ );
		return [ ...expansionWords ];
	},
	getOptionLabel( item: SearchOption, filterValue: string ) {
		return (
			<>
				<Icon icon={ item.subtype === 'page' ? page : post } />
				<span>
					<TextHighlight
						text={ decodeEntities( item.title ) }
						highlight={ filterValue }
					/>
				</span>
			</>
		);
	},
	getOptionCompletion( item: SearchOption ) {
		return <a href={ item.url }>{ item.title }</a>;
	},
};
