import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchResult,
	ResourceMapperField,
	ResourceMapperFields,
} from 'n8n-workflow';
import { listEndpoints } from './GenericFunctions';

export async function searchEndpoints(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const endpoints = await listEndpoints(this);
	const needle = (filter ?? '').toLowerCase();
	const results = endpoints
		.filter((e) => !needle || e.name.toLowerCase().includes(needle))
		.map((e) => ({ name: e.name, value: e.name, description: e.description || undefined }));
	return { results };
}

function fieldType(schema: IDataObject): ResourceMapperField['type'] {
	if (Array.isArray(schema.enum)) return 'options';
	switch (schema.type) {
		case 'number':
		case 'integer':
			return 'number';
		case 'boolean':
			return 'boolean';
		case 'array':
			return 'array';
		case 'object':
			return 'object';
		default:
			return 'string';
	}
}

/** Builds the input fields of the selected endpoint from its JSON Schema. */
export async function getEndpointFields(this: ILoadOptionsFunctions): Promise<ResourceMapperFields> {
	const name = this.getNodeParameter('endpoint', undefined, { extractValue: true }) as string;
	if (!name) return { fields: [] };
	const endpoint = (await listEndpoints(this)).find((e) => e.name === name);
	const schema = endpoint?.input_schema ?? {};
	const properties = (schema.properties ?? {}) as Record<string, IDataObject>;
	const required = Array.isArray(schema.required) ? (schema.required as string[]) : [];
	const fields: ResourceMapperField[] = Object.entries(properties).map(([id, prop]) => {
		const type = fieldType(prop);
		const field: ResourceMapperField = {
			id,
			displayName: id,
			required: required.includes(id),
			defaultMatch: false,
			canBeUsedToMatch: false,
			display: true,
			type,
		};
		if (type === 'options') {
			field.options = (prop.enum as unknown[]).map((v) => ({ name: String(v), value: v as string }));
		}
		return field;
	});
	return { fields };
}
