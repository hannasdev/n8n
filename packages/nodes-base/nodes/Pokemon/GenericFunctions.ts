import type {
	IExecuteFunctions,
	IDataObject,
	ILoadOptionsFunctions,
	JsonObject,
	IHttpRequestMethods,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

const POKEAPI_BASE_URL = 'https://pokeapi.co/api/v2';

export async function pokeApiRequest(
	this: IExecuteFunctions | ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	endpoint: string,
	qs: IDataObject = {},
): Promise<any> {
	try {
		return await this.helpers.httpRequest({
			method,
			url: `${POKEAPI_BASE_URL}${endpoint}`,
			qs,
			json: true,
		});
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject);
	}
}

export async function pokeApiRequestAllItems(
	this: IExecuteFunctions,
	endpoint: string,
): Promise<IDataObject[]> {
	const returnData: IDataObject[] = [];
	const limit = 100;
	let offset = 0;

	let responseData: { count: number; results: IDataObject[] };

	do {
		responseData = await pokeApiRequest.call(this, 'GET', endpoint, { limit, offset });
		returnData.push(...responseData.results);
		offset += limit;
	} while (offset < responseData.count);

	return returnData;
}
