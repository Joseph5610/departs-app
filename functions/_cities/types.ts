import type { Env } from '../_core/types';
import type { CityConfig } from '../_core/cityConfig';
import type { CityUseCases } from '../_domain/useCases';

/** A city is a declaration: its config, and which use-cases answer for it. */
export interface City {
    config: CityConfig;
    /** The city's use-case factory, imported on first use so an isolate loads only the networks it serves. */
    load(): Promise<(env: Env) => CityUseCases>;
}
