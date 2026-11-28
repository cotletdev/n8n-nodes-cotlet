import type {
	IDataObject,
	IExecuteFunctions,
	JsonObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { properties } from './descriptions';
import { callEndpoint, cotletRequest, listEndpoints } from './GenericFunctions';
import { getEndpointFields, searchEndpoints } from './methods';

type MapperValue = {
	mappingMode?: string;
	value?: IDataObject | null;
	schema?: Array<{ id: string; removed?: boolean }>;
};

function readInput(context: IExecuteFunctions, itemIndex: number, item: INodeExecutionData): IDataObject {
	if (context.getNodeParameter('inputMode', itemIndex, 'fields') === 'json') {
		const raw = context.getNodeParameter('inputJson', itemIndex, '{}') as string | IDataObject;
		let parsed: unknown = raw;
		if (typeof raw === 'string') {
			try {
				parsed = raw.trim() ? JSON.parse(raw) : {};
			} catch {
				throw new NodeOperationError(context.getNode(), 'Input as JSON is not valid JSON', {
					itemIndex,
				});
			}
		}
		if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
			throw new NodeOperationError(context.getNode(), 'Input as JSON must be a JSON object', {
				itemIndex,
			});
		}
		return parsed as IDataObject;
	}
	const mapper = context.getNodeParameter('inputFields', itemIndex, {}) as MapperValue;
	let values: IDataObject = {};
	if (mapper.mappingMode === 'autoMapInputData') {
		const ids = (mapper.schema ?? []).filter((f) => !f.removed).map((f) => f.id);
		for (const id of ids) if (id in item.json) values[id] = item.json[id] as IDataObject;
	} else {
		values = { ...(mapper.value ?? {}) };
	}
	for (const key of Object.keys(values)) {
		if (values[key] === null || values[key] === undefined || values[key] === '') delete values[key];
	}
	return values;
}

export class Cotlet implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Cotlet',
		name: 'cotlet',
		icon: { light: 'file:cotlet.svg', dark: 'file:cotlet.dark.svg' },
		group: ['input'],
		version: [1],
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Call your own Cotlet Custom API endpoints. Cotlet is a cloud browser for AI agents and a Custom API creator: build an API endpoint for any web app at cotlet.dev, then call it from n8n.',
		defaults: { name: 'Cotlet' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'cotletApi', required: true }],
		properties,
	};

	methods = {
		listSearch: { searchEndpoints },
		resourceMapping: { getEndpointFields },
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;

				if (resource === 'endpoint' && operation === 'call') {
					const name = (
						this.getNodeParameter('endpoint', i, '', { extractValue: true }) as string
					).trim();
					if (!name) {
						throw new NodeOperationError(this.getNode(), 'Select or enter an endpoint name', {
							itemIndex: i,
						});
					}
					const answer = await callEndpoint(this, name, readInput(this, i, items[i]));
					const data = answer.data;
					const json: IDataObject =
						typeof data === 'object' && data !== null && !Array.isArray(data)
							? { ...(data as IDataObject) }
							: { data };
					json._cotlet = { run_id: answer.run_id as string };
					returnData.push({ json, pairedItem: { item: i } });
				} else if (resource === 'endpoint' && operation === 'list') {
					for (const endpoint of await listEndpoints(this)) {
						returnData.push({
							json: {
								name: endpoint.name,
								description: endpoint.description ?? '',
								url: endpoint.url ?? '',
								input_schema: endpoint.input_schema ?? {},
								output_schema: endpoint.output_schema ?? {},
							},
							pairedItem: { item: i },
						});
					}
				} else if (resource === 'run' && operation === 'get') {
					const runId = (this.getNodeParameter('runId', i) as string).trim();
					const { body } = await cotletRequest(this, 'GET', `/custom/runs/${encodeURIComponent(runId)}`);
					returnData.push({ json: body as IDataObject, pairedItem: { item: i } });
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`Unknown operation: ${resource} / ${operation}`,
						{ itemIndex: i },
					);
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, {
						message: error.message,
						description: error.description ?? undefined,
						httpCode: error.httpCode ?? undefined,
						itemIndex: i,
					});
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
