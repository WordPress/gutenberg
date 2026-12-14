import { useEntityRecords, store as coreStore } from '@wordpress/core-data';
import type { TemplatePartArea, WpTemplatePart } from '@wordpress/core-data';
import { useSelect } from '@wordpress/data';
import { privateApis as blockLibraryPrivateApis } from '@wordpress/block-library';
import {
	TEMPLATE_PART_AREA_DEFAULT_CATEGORY,
	TEMPLATE_PART_POST_TYPE,
} from '../../utils/constants';
import { unlock } from '../../lock-unlock';
import type { TemplatePartAreaGroup } from './types';

const { NAVIGATION_OVERLAY_TEMPLATE_PART_AREA } = unlock(
	blockLibraryPrivateApis
);

const useTemplatePartsGroupedByArea = ( items: WpTemplatePart[] | null ) => {
	const allItems = items || [];

	const templatePartAreas = useSelect(
		( select ) =>
			select( coreStore ).getCurrentTheme()
				?.default_template_part_areas || [],
		[]
	);

	// Create map of template areas ensuring that default areas are displayed before
	// any custom registered template part areas.
	const knownAreas: Record< string, TemplatePartAreaGroup > = {
		header: {},
		footer: {},
		sidebar: {},
		uncategorized: {},
		[ NAVIGATION_OVERLAY_TEMPLATE_PART_AREA ]: {},
	};

	templatePartAreas.forEach(
		( templatePartArea: TemplatePartArea ) =>
			( knownAreas[ templatePartArea.area ] = {
				...templatePartArea,
				templateParts: [],
			} )
	);

	const groupedByArea = allItems.reduce( ( accumulator, item ) => {
		const key = accumulator[ item.area ]
			? item.area
			: TEMPLATE_PART_AREA_DEFAULT_CATEGORY;
		accumulator[ key ]?.templateParts?.push( item );
		return accumulator;
	}, knownAreas );

	return groupedByArea;
};

export default function useTemplatePartAreas() {
	const { records: templateParts, isResolving: isLoading } =
		useEntityRecords< WpTemplatePart >(
			'postType',
			TEMPLATE_PART_POST_TYPE,
			{ per_page: -1 }
		);

	return {
		hasTemplateParts: templateParts ? !! templateParts.length : false,
		isLoading,
		templatePartAreas: useTemplatePartsGroupedByArea( templateParts ),
	};
}
