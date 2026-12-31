import { ENGINE_PRESETS, FIELDS, type EngineSpec } from './engines';

// The engine list of /solver (edited, duplicated, removed) and which engines are ticked, kept in localStorage.
// A preset left as shipped is stored as its id only, so it keeps following the defaults of the code.

export const freshVariants = (): EngineSpec[] => ENGINE_PRESETS.map(p => ({ ...p, options: { ...p.options } }));

export interface SolverSettings { variants: EngineSpec[]; runPick: string[]; benchPick: string[] }

export const defaultSettings = (): SolverSettings => ({ variants: freshVariants(), runPick: ['beam'], benchPick: ['ga-staged', 'beam', 'exact'] });

const KEY = 'switch-solver';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

const same = (a: EngineSpec, b: EngineSpec) => a.label === b.label && a.kind === b.kind
    && FIELDS[a.kind].every(f => a.options[f.key] === b.options[f.key]);

export function saveSettings({ variants, runPick, benchPick }: SolverSettings, store?: Store) {
    const list = variants.map(v => {
        const preset = ENGINE_PRESETS.find(p => p.id === v.id);
        return preset && same(v, preset) ? v.id : v;
    });
    // Presets the user removed, so that a preset added to the code later still shows up
    const removed = ENGINE_PRESETS.filter(p => !variants.some(v => v.id === p.id)).map(p => p.id);
    try { (store ?? localStorage).setItem(KEY, JSON.stringify({ list, removed, runPick, benchPick })); } catch {}
}

const isSpec = (v: unknown): v is EngineSpec => {
    const s = v as EngineSpec | null;
    return !!s && typeof s.id === 'string' && typeof s.label === 'string' && Object.hasOwn(FIELDS, s.kind)
        && !!s.options && typeof s.options === 'object';
};

export function loadSettings(store?: Store): SolverSettings {
    const fallback = defaultSettings();
    try {
        const saved = JSON.parse((store ?? localStorage).getItem(KEY) || 'null');
        if (!saved) return fallback;
        const variants: EngineSpec[] = [];
        for (const item of saved.list) {
            const found = typeof item === 'string' ? fallback.variants.find(p => p.id === item) : isSpec(item) ? item : undefined;
            if (found) variants.push(found);
        }
        variants.push(...fallback.variants.filter(p => !variants.some(v => v.id === p.id) && !saved.removed.includes(p.id)));
        if (!variants.length) return fallback;
        const known = (ids: string[]) => ids.filter(id => variants.some(v => v.id === id));
        const run = known(saved.runPick);
        return { variants, runPick: run.length ? run : [variants[0].id], benchPick: known(saved.benchPick) };
    } catch {
        return fallback;
    }
}
