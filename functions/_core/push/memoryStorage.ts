import type { WatchStorage } from './watch';

/** A Durable Object's storage in memory, for the watches' tests; values are copied in and out, as the real one serializes them. */
export class MemoryStorage implements WatchStorage {
    data = new Map<string, unknown>();
    alarm: number | null = null;
    writes = 0;
    lists = 0;
    largestList = 0;
    async get<T>(key: string) { return structuredClone(this.data.get(key)) as T | undefined; }
    async put<T>(key: string, value: T) { this.writes++; this.data.set(key, structuredClone(value)); }
    delete(key: string): Promise<boolean>;
    delete(keys: string[]): Promise<number>;
    async delete(keys: string | string[]) {
        if (typeof keys === 'string') return this.data.delete(keys);
        return keys.filter(key => this.data.delete(key)).length;
    }
    async list<T>({ prefix, startAfter, limit = Infinity }: { prefix: string; startAfter?: string; limit?: number }) {
        this.lists++;
        const entries = [...this.data].filter(([key]) => key.startsWith(prefix) && (startAfter === undefined || key > startAfter)).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, limit);
        this.largestList = Math.max(this.largestList, entries.length);
        return new Map(entries.map(([key, value]) => [key, structuredClone(value) as T]));
    }
    async deleteAll() { this.data.clear(); this.alarm = null; }
    async getAlarm() { return this.alarm; }
    async setAlarm(at: number) { this.alarm = at; }
}
