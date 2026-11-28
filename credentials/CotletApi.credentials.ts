import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class CotletApi implements ICredentialType {
	name = 'cotletApi';

	displayName = 'Cotlet API';

	icon: Icon = { light: 'file:cotlet.svg', dark: 'file:cotlet.dark.svg' };

	documentationUrl = 'https://cotlet.dev/custom-api';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Your Cotlet API key. Create one in the Cotlet console under API keys.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://cotlet.dev/api/v1',
			url: '/custom',
			method: 'GET',
		},
	};
}
