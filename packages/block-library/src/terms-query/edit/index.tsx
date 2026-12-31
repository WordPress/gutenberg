import { useSelect } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import TermsQueryContent from './terms-query-content';
import TermsQueryPlaceholder from './terms-query-placeholder';
import type { TermsQueryEditProps } from '../types';

const TermsQueryEdit = ( props: TermsQueryEditProps ) => {
	const hasInnerBlocks = useSelect(
		( select ) =>
			!! select( blockEditorStore ).getBlocks( props.clientId ).length,
		[ props.clientId ]
	);
	const Component = hasInnerBlocks
		? TermsQueryContent
		: TermsQueryPlaceholder;
	return <Component { ...props } />;
};

export default TermsQueryEdit;
