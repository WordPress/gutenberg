import type { ReactNode } from 'react';

export interface CustomFieldsConfirmationProps {
	willEnable?: boolean;
}

export interface EnableCustomFieldsOptionProps {
	label?: string;
}

export interface EnablePanelOptionProps {
	panelName: string;
	label: string;
}

export interface MetaBoxesSectionProps {
	title?: ReactNode;
	description?: ReactNode;
}
