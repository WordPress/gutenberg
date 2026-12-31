import { useMemo, useState } from '@wordpress/element';
import { Badge } from '@wordpress/ui';
import DataForm from '../index';
import type { CardDescriptionVisibility, Field, Form } from '../../types';

const LayoutCardComponent = ( {
	withHeader,
	withSummary,
	isCollapsible,
	isOpened,
	headingLevel,
	descriptionVisibility,
}: {
	withHeader: boolean;
	withSummary: boolean;
	isCollapsible: boolean;
	isOpened?: boolean;
	headingLevel?: 1 | 2 | 3 | 4 | 5 | 6;
	descriptionVisibility?: CardDescriptionVisibility;
} ) => {
	type Customer = {
		name: string;
		email: string;
		phone: string;
		plan: string;
		shippingAddress: string;
		billingAddress: string;
		displayPayments: boolean;
		totalOrders: number;
		totalRevenue: number;
		averageOrderValue: number;
		hasVat: boolean;
		vat: number;
		commission: number;
		fileSize: number;
		dimensions: string;
		fileType: string;
		dueDate: string;
	};

	const customerFields: Field< Customer >[] = [
		{
			id: 'name',
			label: 'Customer name',
			type: 'text',
		},
		{
			id: 'phone',
			label: 'Phone',
			type: 'text',
		},
		{
			id: 'email',
			label: 'Email',
			type: 'email',
		},
		{
			id: 'plan',
			label: 'Plan',
			type: 'text',
			Edit: 'toggleGroup',
			elements: [
				{ value: 'basic', label: 'Basic' },
				{ value: 'business', label: 'Business' },
				{ value: 'vip', label: 'VIP' },
			],
		},
		{
			id: 'shippingAddress',
			label: 'Shipping address',
			type: 'text',
		},
		{
			id: 'billingAddress',
			label: 'Billing address',
			type: 'text',
		},
		{
			id: 'displayPayments',
			label: 'Display payments?',
			type: 'boolean',
		},
		{
			id: 'fileSize',
			label: 'File size',
			type: 'integer',
			readOnly: true,
		},
		{
			id: 'dimensions',
			label: 'Dimensions',
			type: 'text',
			readOnly: true,
		},
		{
			// No type and no Edit: a read-only field without an edit control.
			id: 'fileType',
			label: 'File type',
			readOnly: true,
		},
		{
			// No type and no Edit: a read-only field rendered as its own card.
			id: 'payments',
			label: 'Payments',
			readOnly: true, // Triggers using the render method instead of Edit.
			isVisible: ( item ) => item.displayPayments,
			render: ( { item } ) => {
				return (
					<p style={ { margin: 0 } }>
						The customer has made a total of { item.totalOrders }{ ' ' }
						orders, amounting to { item.totalRevenue } dollars. The
						average order value is { item.averageOrderValue }{ ' ' }
						dollars.
					</p>
				);
			},
		},
		{
			id: 'vat',
			label: 'VAT',
			type: 'integer',
		},
		{
			id: 'commission',
			label: 'Commission',
			type: 'integer',
		},
		{
			id: 'dueDate',
			label: 'Due date',
			type: 'text',
			render: ( { item } ) => {
				return <Badge>{ `Due on: ${ item.dueDate }` }</Badge>;
			},
		},
		{
			id: 'plan-summary',
			type: 'text',
			readOnly: true,
			render: ( { item } ) => {
				return <Badge>{ item.plan }</Badge>;
			},
		},
	];

	const [ customer, setCustomer ] = useState< Customer >( {
		name: 'Danyka Romaguera',
		email: 'aromaguera@example.org',
		phone: '1-828-352-1250',
		plan: 'Business',
		shippingAddress: 'N/A',
		billingAddress: 'Danyka Romaguera, West Myrtiehaven, 80240-4282, BI',
		displayPayments: true,
		totalOrders: 2,
		totalRevenue: 1430,
		fileSize: 1024,
		dimensions: '1920x1080',
		fileType: 'JPEG',
		averageOrderValue: 715,
		hasVat: true,
		vat: 10,
		commission: 5,
		dueDate: 'March 1st, 2028',
	} );

	const getCardLayoutFromStoryArgs = ( {
		summary,
		withSummary: displaySummary,
		withHeader: header,
		isCollapsible: collapsible,
		isOpened: opened,
		headingLevel: level,
		descriptionVisibility: visibility,
	}: {
		summary?: string | string[] | { id: string; visibility: 'always' }[];
		withSummary?: boolean;
		withHeader?: boolean;
		isCollapsible?: boolean;
		isOpened?: boolean;
		headingLevel?: 1 | 2 | 3 | 4 | 5 | 6;
		descriptionVisibility?: CardDescriptionVisibility;
	} ) => {
		return {
			type: 'card' as const,
			summary: displaySummary ? summary : undefined,
			...( header === false
				? { withHeader: false as const }
				: {
						withHeader: true as const,
						isCollapsible: collapsible,
						isOpened: opened,
						headingLevel: level,
						descriptionVisibility: visibility,
					} ),
		};
	};

	const form: Form = useMemo(
		() => ( {
			layout: { type: 'card' },
			fields: [
				{
					id: 'customerCard',
					layout: getCardLayoutFromStoryArgs( {
						summary: [ 'name', 'plan-summary' ],
						withHeader: withHeader ?? true,
						withSummary,
						isCollapsible,
						isOpened,
						headingLevel,
						descriptionVisibility,
					} ),
					label: 'Customer',
					description:
						'Enter your contact details, plan type, and addresses to complete your customer information.',
					children: [
						{
							id: 'customerContact',
							label: 'Contact',
							layout: {
								type: 'panel',
								labelPosition: 'top',
							},
							children: [
								{
									id: 'name',
									layout: {
										type: 'regular',
										labelPosition: 'top',
									},
								},
								{
									id: 'phone',
									layout: {
										type: 'regular',
										labelPosition: 'top',
									},
								},
								{
									id: 'email',
									layout: {
										type: 'regular',
										labelPosition: 'top',
									},
								},
							],
						},
						{
							id: 'plan',
							layout: { type: 'panel', labelPosition: 'top' },
						},
						{
							id: 'shippingAddress',
							layout: { type: 'panel', labelPosition: 'top' },
						},
						{
							id: 'billingAddress',
							layout: { type: 'panel', labelPosition: 'top' },
						},
						'displayPayments',
					],
				},
				{
					id: 'payments',
					layout: getCardLayoutFromStoryArgs( {
						withHeader: false,
					} ),
				},
				{
					id: 'fileDetails',
					label: 'File details',
					description: 'The size, dimensions, and type of the file.',
					layout: getCardLayoutFromStoryArgs( {
						withHeader,
						withSummary,
						isCollapsible,
						isOpened,
						headingLevel,
						descriptionVisibility:
							descriptionVisibility ?? 'always',
					} ),
					children: [ 'fileSize', 'dimensions', 'fileType' ],
				},
				{
					id: 'taxConfiguration',
					label: 'Taxes',
					layout: getCardLayoutFromStoryArgs( {
						summary: [ { id: 'dueDate', visibility: 'always' } ],
						withHeader,
						withSummary,
						isCollapsible,
						isOpened: isOpened ?? false,
						headingLevel,
					} ),
					children: [ 'vat', 'commission' ],
				},
			],
		} ),
		[
			withHeader,
			withSummary,
			isCollapsible,
			isOpened,
			headingLevel,
			descriptionVisibility,
		]
	);

	return (
		<DataForm
			data={ customer }
			fields={ customerFields }
			form={ form }
			onChange={ ( edits ) =>
				setCustomer( ( prev ) => ( {
					...prev,
					...edits,
				} ) )
			}
		/>
	);
};

export default LayoutCardComponent;
