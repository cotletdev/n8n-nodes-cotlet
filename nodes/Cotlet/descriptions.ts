import type { INodeProperties } from 'n8n-workflow';

const showCall = { resource: ['endpoint'], operation: ['call'] };

export const properties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Endpoint', value: 'endpoint' },
			{ name: 'Run', value: 'run' },
		],
		default: 'endpoint',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['endpoint'] } },
		options: [
			{
				name: 'Call',
				value: 'call',
				description: 'Call one of your Custom API endpoints',
				action: 'Call an endpoint',
			},
			{
				name: 'List',
				value: 'list',
				description: 'List your Custom API endpoints',
				action: 'List endpoints',
			},
		],
		default: 'call',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['run'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				description: 'Get the status and result of a call by run ID',
				action: 'Get a run',
			},
		],
		default: 'get',
	},
	{
		displayName: 'Endpoint',
		name: 'endpoint',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		description: 'The Custom API endpoint to call, built in the Cotlet console',
		displayOptions: { show: showCall },
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: {
					searchListMethod: 'searchEndpoints',
					searchable: true,
				},
			},
			{
				displayName: 'By Name',
				name: 'name',
				type: 'string',
				placeholder: 'e.g. jobs_for_day',
			},
		],
	},
	{
		displayName: 'Input',
		name: 'inputMode',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: showCall },
		options: [
			{ name: 'Fields', value: 'fields', description: 'Fill in the endpoint input fields' },
			{ name: 'JSON', value: 'json', description: 'Send a raw JSON object as the input' },
		],
		default: 'fields',
		description: 'How to provide the input of the endpoint',
	},
	{
		displayName: 'Input Fields',
		name: 'inputFields',
		type: 'resourceMapper',
		noDataExpression: true,
		default: { mappingMode: 'defineBelow', value: null },
		required: true,
		displayOptions: { show: { ...showCall, inputMode: ['fields'] } },
		typeOptions: {
			loadOptionsDependsOn: ['endpoint.value'],
			resourceMapper: {
				resourceMapperMethod: 'getEndpointFields',
				mode: 'add',
				fieldWords: { singular: 'field', plural: 'fields' },
				addAllFields: true,
				supportAutoMap: true,
			},
		},
	},
	{
		displayName: 'Input as JSON',
		name: 'inputJson',
		type: 'json',
		default: '{}',
		displayOptions: { show: { ...showCall, inputMode: ['json'] } },
		description: 'The input of the endpoint as a JSON object. Replaces the input fields.',
	},
	{
		displayName: 'Run ID',
		name: 'runId',
		type: 'string',
		default: '',
		required: true,
		displayOptions: { show: { resource: ['run'], operation: ['get'] } },
		description: 'The run ID returned by an endpoint call',
	},
];
