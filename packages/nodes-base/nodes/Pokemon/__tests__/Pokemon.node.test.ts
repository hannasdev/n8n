import { mockDeep } from 'jest-mock-extended';
import type { IExecuteFunctions } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

import { Pokemon } from '../Pokemon.node';
import * as GenericFunctions from '../GenericFunctions';

const MOCK_PIKACHU = {
	id: 25,
	name: 'pikachu',
	base_experience: 112,
	height: 4,
	weight: 60,
	abilities: [{ ability: { name: 'static', url: 'https://pokeapi.co/api/v2/ability/9/' } }],
	types: [{ type: { name: 'electric', url: 'https://pokeapi.co/api/v2/type/13/' } }],
};

const MOCK_POKEMON_LIST = [
	{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' },
	{ name: 'ivysaur', url: 'https://pokeapi.co/api/v2/pokemon/2/' },
	{ name: 'venusaur', url: 'https://pokeapi.co/api/v2/pokemon/3/' },
];

describe('Pokémon Node', () => {
	let node: Pokemon;
	let mockExecuteFunctions: jest.Mocked<IExecuteFunctions>;
	let pokeApiRequestSpy: jest.SpyInstance;
	let pokeApiRequestAllItemsSpy: jest.SpyInstance;

	beforeEach(() => {
		node = new Pokemon();
		mockExecuteFunctions = mockDeep<IExecuteFunctions>();

		pokeApiRequestSpy = jest.spyOn(GenericFunctions, 'pokeApiRequest');
		pokeApiRequestAllItemsSpy = jest.spyOn(GenericFunctions, 'pokeApiRequestAllItems');

		mockExecuteFunctions.getInputData.mockReturnValue([{ json: {} }]);
		mockExecuteFunctions.getNode.mockReturnValue({
			id: 'test-node',
			name: 'Pokémon',
			type: 'n8n-nodes-base.pokemon',
			typeVersion: 1,
			position: [0, 0],
			parameters: {},
		});
		(mockExecuteFunctions.helpers.returnJsonArray as jest.Mock).mockImplementation((data) =>
			Array.isArray(data) ? data.map((item) => ({ json: item })) : [{ json: data }],
		);
		(mockExecuteFunctions.helpers.constructExecutionMetaData as jest.Mock).mockImplementation(
			(data, meta) =>
				data.map((item: { json: unknown }) => ({
					...item,
					pairedItem: meta?.itemData?.item ?? 0,
				})),
		);
	});

	afterEach(() => {
		jest.resetAllMocks();
	});

	describe('get operation', () => {
		beforeEach(() => {
			mockExecuteFunctions.getNodeParameter.mockImplementation((param) => {
				const params: Record<string, string | number | boolean> = {
					resource: 'pokemon',
					operation: 'get',
				};
				return params[param as string];
			});
		});

		it('returns Pokémon data when fetched by name', async () => {
			mockExecuteFunctions.getNodeParameter.mockImplementation((param) => {
				const params: Record<string, string | number | boolean> = {
					resource: 'pokemon',
					operation: 'get',
					pokemonNameOrId: 'pikachu',
				};
				return params[param as string];
			});
			pokeApiRequestSpy.mockResolvedValue(MOCK_PIKACHU);

			const result = await node.execute.call(mockExecuteFunctions);

			expect(pokeApiRequestSpy).toHaveBeenCalledWith('GET', '/pokemon/pikachu');
			expect(result[0][0].json).toEqual(MOCK_PIKACHU);
		});

		it('returns Pokémon data when fetched by numeric ID', async () => {
			mockExecuteFunctions.getNodeParameter.mockImplementation((param) => {
				const params: Record<string, string | number | boolean> = {
					resource: 'pokemon',
					operation: 'get',
					pokemonNameOrId: '25',
				};
				return params[param as string];
			});
			pokeApiRequestSpy.mockResolvedValue(MOCK_PIKACHU);

			const result = await node.execute.call(mockExecuteFunctions);

			expect(pokeApiRequestSpy).toHaveBeenCalledWith('GET', '/pokemon/25');
			expect(result[0][0].json).toEqual(MOCK_PIKACHU);
		});

		it('normalises the name to lowercase before requesting', async () => {
			mockExecuteFunctions.getNodeParameter.mockImplementation((param) => {
				const params: Record<string, string | number | boolean> = {
					resource: 'pokemon',
					operation: 'get',
					pokemonNameOrId: 'PIKACHU',
				};
				return params[param as string];
			});
			pokeApiRequestSpy.mockResolvedValue(MOCK_PIKACHU);

			await node.execute.call(mockExecuteFunctions);

			expect(pokeApiRequestSpy).toHaveBeenCalledWith('GET', '/pokemon/pikachu');
		});

		it('re-throws the error when continueOnFail is false', async () => {
			mockExecuteFunctions.getNodeParameter.mockImplementation((param) => {
				const params: Record<string, string | number | boolean> = {
					resource: 'pokemon',
					operation: 'get',
					pokemonNameOrId: 'unknown-pokemon',
				};
				return params[param as string];
			});
			mockExecuteFunctions.continueOnFail.mockReturnValue(false);
			const apiError = new NodeApiError(mockExecuteFunctions.getNode(), {
				message: 'Not Found',
			} as never);
			pokeApiRequestSpy.mockRejectedValue(apiError);

			await expect(node.execute.call(mockExecuteFunctions)).rejects.toThrow(NodeApiError);
		});

		it('stores the error in output when continueOnFail is true', async () => {
			mockExecuteFunctions.getNodeParameter.mockImplementation((param) => {
				const params: Record<string, string | number | boolean> = {
					resource: 'pokemon',
					operation: 'get',
					pokemonNameOrId: 'unknown-pokemon',
				};
				return params[param as string];
			});
			mockExecuteFunctions.continueOnFail.mockReturnValue(true);
			pokeApiRequestSpy.mockRejectedValue(new Error('Not Found'));

			const result = await node.execute.call(mockExecuteFunctions);

			expect(result[0][0].json).toMatchObject({ error: 'Not Found' });
		});
	});

	describe('getMany operation', () => {
		it('returns a limited list of Pokémon', async () => {
			mockExecuteFunctions.getNodeParameter.mockImplementation((param) => {
				const params: Record<string, string | number | boolean> = {
					resource: 'pokemon',
					operation: 'getMany',
					returnAll: false,
					limit: 3,
				};
				return params[param as string];
			});
			pokeApiRequestSpy.mockResolvedValue({ count: 1302, results: MOCK_POKEMON_LIST });

			const result = await node.execute.call(mockExecuteFunctions);

			expect(pokeApiRequestSpy).toHaveBeenCalledWith('GET', '/pokemon', { limit: 3 });
			expect(result[0]).toHaveLength(3);
			expect(result[0][0].json).toEqual(MOCK_POKEMON_LIST[0]);
		});

		it('returns all Pokémon when returnAll is true', async () => {
			mockExecuteFunctions.getNodeParameter.mockImplementation((param) => {
				const params: Record<string, string | number | boolean> = {
					resource: 'pokemon',
					operation: 'getMany',
					returnAll: true,
				};
				return params[param as string];
			});
			pokeApiRequestAllItemsSpy.mockResolvedValue(MOCK_POKEMON_LIST);

			const result = await node.execute.call(mockExecuteFunctions);

			expect(pokeApiRequestAllItemsSpy).toHaveBeenCalledWith('/pokemon');
			expect(result[0]).toHaveLength(3);
		});
	});
});
