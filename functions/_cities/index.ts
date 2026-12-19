import type { Env } from '../_core/types';
import type { CityConfig } from '../_core/cityConfig';
import type { CityUseCases, VehicleDetailUseCase } from '../_domain/useCases';
import type { City } from './types';
import { city as prague } from './prague';
import { city as brno } from './brno';
import { city as presov } from './presov';
import { city as duk } from './duk';
import { city as idzk } from './idzk';
import { city as jihlava } from './jihlava';

/** Every city's declaration lives in its own file here; this is the lookup by slug. */
const CITIES: Record<string, City> = { prague, brno, presov, duk, idzk, jihlava };

export const CITY_REGISTRY: Record<string, CityConfig> = Object.fromEntries(
    Object.entries(CITIES).map(([slug, city]) => [slug, city.config])
);

export function getCityConfig(slug: string): CityConfig | null {
    return CITY_REGISTRY[slug] ?? null;
}

export function getCity(slug: string): City | null {
    return CITIES[slug] ?? null;
}

/** A detail that names no operator of its own names the network's. */
function withNetworkOperator(detail: VehicleDetailUseCase, operator: string): VehicleDetailUseCase {
    return {
        async getVehicleDetail(ctx) {
            const result = await detail.getVehicleDetail(ctx);
            if (result.vehicle_descriptor?.operator) return result;
            return { ...result, vehicle_descriptor: { ...result.vehicle_descriptor, operator } };
        },
    };
}

const built = new WeakMap<Env, Map<City, CityUseCases>>();

/** A city's use-cases, built once per `env`: they hold no request state, so requests share them. */
export async function useCasesOf(city: City, env: Env): Promise<CityUseCases> {
    let byCity = built.get(env);
    if (!byCity) {
        byCity = new Map();
        built.set(env, byCity);
    }
    let useCases = byCity.get(city);
    if (!useCases) {
        const created = (await city.load())(env);
        // Requests that awaited the import together keep the first build, so the city's caches are shared.
        useCases = byCity.get(city);
        if (useCases) return useCases;
        const operator = city.config.networkOperator;
        useCases = operator ? { ...created, detail: withNetworkOperator(created.detail, operator) } : created;
        byCity.set(city, useCases);
    }
    return useCases;
}

/** The use-cases that answer for a city. Throws for a slug that is not registered. */
export function getCityUseCases(slug: string, env: Env): Promise<CityUseCases> {
    const city = getCity(slug);
    if (!city) throw new Error(`Unknown city: ${slug}`);
    return useCasesOf(city, env);
}
