export type Section = [ string, ( updatedSection: string ) => void ];

export interface GlobalStylesPageActionsProps {
	isStyleBookOpened: boolean;
	setIsStyleBookOpened: ( isStyleBookOpened: boolean ) => void;
	path: string;
	section: Section[ 0 ];
	onChangeSection: Section[ 1 ];
}
