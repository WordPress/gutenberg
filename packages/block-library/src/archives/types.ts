export interface ArchivesAttributes extends Record< string, unknown > {
	displayAsDropdown: boolean;
	showLabel: boolean;
	label?: string;
	showPostCounts: boolean;
	type: string;
}
