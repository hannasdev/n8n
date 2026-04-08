import type {
	IExecuteFunctions,
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { pokeApiRequest, pokeApiRequestAllItems } from './GenericFunctions';

export class Pokemon implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Pokémon',
		name: 'pokemon',
		icon: 'file:pokemon.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Consume the PokéAPI',
		defaults: {
			name: 'Pokémon',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		properties: [
			// ----------------------------------
			//         Resources
			// ----------------------------------
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Pokémon',
						value: 'pokemon',
					},
				],
				default: 'pokemon',
			},

			// ----------------------------------
			//         Operations
			// ----------------------------------
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['pokemon'],
					},
				},
				options: [
					{
						name: 'Get',
						value: 'get',
						description: 'Get a Pokémon by name or ID',
						action: 'Get a Pokémon',
					},
					{
						name: 'Get Many',
						value: 'getMany',
						description: 'Get a list of Pokémon',
						action: 'Get many Pokémon',
					},
				],
				default: 'get',
			},

			// ----------------------------------
			//         Fields: pokemon > get
			// ----------------------------------
			{
				displayName: 'Name or ID',
				name: 'pokemonNameOrId',
				type: 'string',
				required: true,
				default: '',
				description: 'The name or numeric ID of the Pokémon to retrieve (e.g. "ditto" or "132")',
				displayOptions: {
					show: {
						resource: ['pokemon'],
						operation: ['get'],
					},
				},
			},

			// ----------------------------------
			//         Fields: pokemon > getMany
			// ----------------------------------
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: false,
				description: 'Whether to return all results or only up to a given limit',
				displayOptions: {
					show: {
						resource: ['pokemon'],
						operation: ['getMany'],
					},
				},
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: {
					minValue: 1,
				},
				default: 20,
				description: 'Max number of results to return',
				displayOptions: {
					show: {
						resource: ['pokemon'],
						operation: ['getMany'],
						returnAll: [false],
					},
				},
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		const resource = this.getNodeParameter('resource', 0);
		const operation = this.getNodeParameter('operation', 0);

		for (let i = 0; i < items.length; i++) {
			try {
				if (resource === 'pokemon') {
					if (operation === 'get') {
						const pokemonNameOrId = this.getNodeParameter('pokemonNameOrId', i) as string;
						const responseData = await pokeApiRequest.call(
							this,
							'GET',
							`/pokemon/${encodeURIComponent(pokemonNameOrId.toLowerCase().trim())}`,
						);

						const executionData = this.helpers.constructExecutionMetaData(
							this.helpers.returnJsonArray(responseData as IDataObject),
							{ itemData: { item: i } },
						);
						returnData.push(...executionData);
					} else if (operation === 'getMany') {
						const returnAll = this.getNodeParameter('returnAll', i);

						let responseData: IDataObject[];

						if (returnAll) {
							responseData = await pokeApiRequestAllItems.call(this, '/pokemon');
						} else {
							const limit = this.getNodeParameter('limit', i) as number;
							const response = await pokeApiRequest.call(this, 'GET', '/pokemon', { limit });
							responseData = response.results as IDataObject[];
						}

						const executionData = this.helpers.constructExecutionMetaData(
							this.helpers.returnJsonArray(responseData),
							{ itemData: { item: i } },
						);
						returnData.push(...executionData);
					} else {
						throw new NodeOperationError(
							this.getNode(),
							`The operation '${operation}' is unknown!`,
							{ itemIndex: i },
						);
					}
				} else {
					throw new NodeOperationError(this.getNode(), `The resource '${resource}' is unknown!`, {
						itemIndex: i,
					});
				}
			} catch (error) {
				if (this.continueOnFail()) {
					const executionErrorData = this.helpers.constructExecutionMetaData(
						this.helpers.returnJsonArray({ error: (error as Error).message }),
						{ itemData: { item: i } },
					);
					returnData.push(...executionErrorData);
					continue;
				}
				throw error;
			}
		}

		return [returnData];
	}
}
