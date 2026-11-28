import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, sleep } from 'n8n-workflow';

export const BASE_URL = 'https://cotlet.dev/api/v1';
export const POLL_INTERVAL_MS = 3000;
export const POLL_MAX_MS = 120000;

type Context = IExecuteFunctions | ILoadOptionsFunctions;

export interface CotletEndpoint {
	name: string;
	description?: string;
	method?: string;
	url?: string;
	input_schema?: IDataObject;
	output_schema?: IDataObject;
}

interface CotletResponse {
	statusCode: number;
	body: unknown;
}

function isObject(value: unknown): value is IDataObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** One request to the Cotlet API. HTTP errors are returned, not thrown, so callers can show code and message. */
async function rawRequest(
	context: Context,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
): Promise<CotletResponse> {
	const response = (await context.helpers.httpRequestWithAuthentication.call(context, 'cotletApi', {
		method,
		url: `${BASE_URL}${path}`,
		body,
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	})) as { statusCode: number; body: unknown };
	return { statusCode: response.statusCode, body: response.body };
}

/** The user-facing error for a failed Cotlet answer: code and message when JSON, else HTTP status and raw text. */
export function cotletError(context: Context, statusCode: number, body: unknown): NodeApiError {
	let message: string;
	let description: string | undefined;
	if (isObject(body)) {
		const code = String(body.code ?? body.error ?? `HTTP ${statusCode}`);
		const text = typeof body.message === 'string' ? body.message : 'The Cotlet API returned an error.';
		message = `${code}: ${text}`;
		const extra = body.request_access_url ?? body.docs_url;
		description = typeof extra === 'string' ? extra : undefined;
	} else {
		const raw = typeof body === 'string' ? body.trim() : '';
		message = `HTTP ${statusCode}: ${raw || 'empty response'}`;
	}
	return new NodeApiError(
		context.getNode(),
		{ message, httpCode: String(statusCode), body: isObject(body) ? body : { raw: body } } as JsonObject,
		{ message, description, httpCode: String(statusCode) },
	);
}

/** A request that must succeed (2xx); anything else becomes a readable error. */
export async function cotletRequest(
	context: Context,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
): Promise<CotletResponse> {
	const response = await rawRequest(context, method, path, body);
	if (response.statusCode >= 400) throw cotletError(context, response.statusCode, response.body);
	return response;
}

export async function listEndpoints(context: Context): Promise<CotletEndpoint[]> {
	const { body } = await cotletRequest(context, 'GET', '/custom');
	const endpoints = isObject(body) ? body.endpoints : undefined;
	return Array.isArray(endpoints) ? (endpoints as unknown as CotletEndpoint[]) : [];
}

/** Polls a run until it succeeded or failed (every 3 s, up to 120 s), then returns its final body. */
async function pollRun(context: IExecuteFunctions, runId: string): Promise<IDataObject> {
	const started = Date.now();
	for (;;) {
		await sleep(POLL_INTERVAL_MS);
		const { body } = await cotletRequest(context, 'GET', `/custom/runs/${encodeURIComponent(runId)}`);
		const run = isObject(body) ? body : {};
		if (run.status === 'succeeded') return run;
		if (run.status === 'failed') throw cotletError(context, 200, run);
		if (run.status === 'expired') throw cotletError(context, 410, run);
		if (Date.now() - started >= POLL_MAX_MS) {
			throw cotletError(context, 504, {
				code: 'POLL_TIMEOUT',
				message: `The call is still running after ${POLL_MAX_MS / 1000} s. Fetch it later with Run > Get, run id ${runId}.`,
			});
		}
	}
}

/** Calls an endpoint; follows a 202 by polling the run. Returns `{ run_id, data }`. */
export async function callEndpoint(
	context: IExecuteFunctions,
	name: string,
	input: IDataObject,
): Promise<IDataObject> {
	const { statusCode, body } = await rawRequest(
		context,
		'POST',
		`/custom/${encodeURIComponent(name)}`,
		input,
	);
	if (statusCode >= 400) throw cotletError(context, statusCode, body);
	const answer = isObject(body) ? body : {};
	if (statusCode === 202) {
		const runId = String(answer.run_id ?? '');
		return await pollRun(context, runId);
	}
	return answer;
}
