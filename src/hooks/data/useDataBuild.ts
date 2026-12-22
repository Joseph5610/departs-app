import { useQuery } from '@tanstack/react-query';
import { dataBuildQueryOptions } from '@/lib/dataBuild';
import type { DataBuildFailure } from '@shared/staticData';

type DataBuild = { build: string; failure: DataBuildFailure | null };

const selectBuild = (data: DataBuild): string => data.build;
const selectFailure = (data: DataBuild): DataBuildFailure | null => data.failure;

/**
 * The dataset's current build, for queries keyed by it: those whose files name trips, which every build
 * renumbers, so a copy from another build must not be shown. Undefined until known.
 */
export function useDataBuild(dataset: string, enabled = true): string | undefined {
    return useQuery({ ...dataBuildQueryOptions(dataset), enabled: enabled && !!dataset, select: selectBuild }).data;
}

/** Why the dataset's static data stopped updating; null while its builds succeed or before it is known. */
export function useDataBuildFailure(dataset: string): DataBuildFailure | null {
    return useQuery({ ...dataBuildQueryOptions(dataset), enabled: !!dataset, select: selectFailure }).data ?? null;
}
