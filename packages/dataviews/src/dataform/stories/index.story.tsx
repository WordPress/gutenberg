import DataForm from '../index';
import LayoutCardComponent from './layout-card';
import LayoutDetailsComponent from './layout-details';
import LayoutMixedComponent from './layout-mixed';
import LayoutRegularComponent from './layout-regular';
import LayoutRowComponent from './layout-row';
import LayoutPanelComponent from './layout-panel';
import DataAdapterComponent from './data-adapter';
import ValidationComponent from './validation';
import ValidationPanelComponent from './validation-panel';
import VisibilityComponent from './visibility';
import CompareComponent from './compare';

const meta = {
	tags: [ 'manifest' ],
	id: 'dataviews-dataform',
	title: 'Design System/DataViews/DataForm',
	component: DataForm,
};
export default meta;

export const LayoutCard = {
	render: LayoutCardComponent,
	argTypes: {
		withHeader: {
			control: { type: 'boolean' },
			description: 'Whether the card has a header.',
		},
		isCollapsible: {
			control: { type: 'boolean' },
			description: 'Whether the card can be collapsed/expanded.',
		},
		isOpened: {
			control: { type: 'boolean' },
			description: 'Whether the card loads opened.',
		},
		withSummary: {
			control: { type: 'boolean' },
			description: 'Whether the card has a summary.',
		},
		headingLevel: {
			control: { type: 'select' },
			description: 'The heading level of the card titles.',
			options: [ 1, 2, 3, 4, 5, 6 ],
		},
		descriptionVisibility: {
			control: { type: 'select' },
			description:
				'When the card descriptions are visible: only while the card is open, or always, in the header.',
			options: [ 'when-open', 'always' ],
		},
	},
	args: {
		withHeader: true,
		withSummary: true,
		isCollapsible: true,
	},
};

export const LayoutDetails = {
	render: LayoutDetailsComponent,
};

export const LayoutPanel = {
	render: LayoutPanelComponent,
	argTypes: {
		labelPosition: {
			control: { type: 'select' },
			description: 'Chooses the label position.',
			options: [ 'default', 'top', 'side', 'none' ],
		},
		openAs: {
			control: { type: 'select' },
			description: 'Chooses how to open the panel.',
			options: [ 'default', 'dropdown', 'modal' ],
		},
		editVisibility: {
			control: { type: 'select' },
			description: 'Chooses when the edit icon is visible.',
			options: [ 'default', 'always', 'on-hover' ],
		},
		showPlaceholderIfEmpty: {
			control: { type: 'boolean' },
			description:
				'Whether the summary shows the field placeholder when the value is empty.',
		},
		applyLabel: {
			control: { type: 'text' },
			description:
				'Custom text for the modal apply button. Defaults to "Apply".',
			if: { arg: 'openAs', eq: 'modal' },
		},
		cancelLabel: {
			control: { type: 'text' },
			description:
				'Custom text for the modal cancel button. Defaults to "Cancel".',
			if: { arg: 'openAs', eq: 'modal' },
		},
		disabled: {
			control: { type: 'boolean' },
			description: 'Disable all fields in the form.',
		},
	},
	args: {
		openAs: 'default',
		showPlaceholderIfEmpty: false,
		disabled: false,
	},
};

export const LayoutRegular = {
	parameters: {
		// FIXME: Story renders unlabeled form controls (label).
		// See: https://github.com/WordPress/gutenberg/issues/81596
		a11y: { test: 'todo' },
	},
	render: LayoutRegularComponent,
	argTypes: {
		labelPosition: {
			control: { type: 'select' },
			description: 'Chooses the label position.',
			options: [ 'default', 'top', 'side', 'none' ],
		},
		disabled: {
			control: { type: 'boolean' },
			description: 'Disable all fields in the form.',
		},
	},
	args: {
		disabled: false,
	},
};

export const LayoutRow = {
	parameters: {
		// FIXME: Story renders unlabeled form controls (label).
		// See: https://github.com/WordPress/gutenberg/issues/81596
		a11y: { test: 'todo' },
	},
	render: LayoutRowComponent,
	argTypes: {
		alignment: {
			control: { type: 'select' },
			description: 'The alignment of the fields.',
			options: [ 'default', 'start', 'center', 'end' ],
		},
	},
	args: {
		alignment: 'default',
	},
};

export const LayoutMixed = {
	render: LayoutMixedComponent,
};

export const Validation = {
	parameters: {
		// FIXME: Error-delegate inputs are unlabeled (label).
		// See: https://github.com/WordPress/gutenberg/issues/81596
		a11y: { test: 'todo' },
	},
	render: ValidationComponent,
	argTypes: {
		layout: {
			control: { type: 'select' },
			description: 'Choose the form layout type.',
			options: [
				'regular',
				'panel-dropdown',
				'panel-modal',
				'card-collapsible',
				'card-not-collapsible',
				'details',
			],
		},
		required: {
			control: { type: 'boolean' },
			description:
				'Whether or not the required validation rule is active (only applies when fieldDistribution is allSame).',
		},
		elements: {
			control: { type: 'select' },
			description:
				'Whether or not the elements validation rule is active.',
			options: [ 'sync', 'async', 'none' ],
		},
		custom: {
			control: { type: 'select' },
			description: 'Whether or not the custom validation rule is active.',
			options: [ 'sync', 'async', 'none' ],
		},
		pattern: {
			control: { type: 'boolean' },
			description:
				'Whether or not the pattern validation rule is active.',
		},
		minMax: {
			control: { type: 'boolean' },
			description:
				'Whether or not the min/max validation rule is active.',
		},
	},
	args: {
		layout: 'regular',
		required: true,
		elements: 'sync',
		custom: 'sync',
		pattern: false,
		minMax: false,
	},
};

export const ValidationPanelErrorIndicator = {
	render: ValidationPanelComponent,
};

export const Visibility = {
	render: VisibilityComponent,
};

export const DataAdapter = {
	render: DataAdapterComponent,
};

export const Compare = {
	render: CompareComponent,
	argTypes: {
		comparisonLayout: {
			control: { type: 'select' },
			description: 'How differences are displayed between revisions.',
			options: [ 'inline', 'stacked', 'side-by-side' ],
		},
	},
	args: {
		comparisonLayout: 'inline',
	},
};
