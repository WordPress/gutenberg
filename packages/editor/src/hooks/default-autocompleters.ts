import { addFilter } from '@wordpress/hooks';
import { linkAutocompleter, userAutocompleter } from '../components';

function setDefaultCompleters( completers: unknown[] = [] ) {
	// Provide copies so filters may directly modify them.
	completers.push( { ...linkAutocompleter }, { ...userAutocompleter } );

	return completers;
}

addFilter(
	'editor.Autocomplete.completers',
	'editor/autocompleters/set-default-completers',
	setDefaultCompleters
);
