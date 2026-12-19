import type { Env } from '../_core/types';
import type { CityUseCases } from '../_domain/useCases';
import { gtfsUseCases } from '../_domain/gtfs/useCases';
import { config } from './idzk';

/** The city's use-cases: loaded only once a request names the city, so an isolate evaluates only the networks it serves. */
export const create: (env: Env) => CityUseCases = () => gtfsUseCases(config);
