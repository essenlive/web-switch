import { describe, expect, it } from 'vitest';
import { defaultSettings, loadSettings, saveSettings } from './presets';

const memory = () => {
    const data = new Map<string, string>();
    return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
};

describe('solver settings', () => {
    it('gives the defaults when nothing or garbage is stored', () => {
        const store = memory();
        expect(loadSettings(store)).toEqual(defaultSettings());
        store.setItem('switch-solver', '{"list":3}');
        expect(loadSettings(store)).toEqual(defaultSettings());
    });

    it('keeps edited, duplicated and removed presets, and the picks', () => {
        const store = memory(), settings = defaultSettings();
        const [beam, staged] = settings.variants;
        beam.options.maxWidth = 6400;
        const copy = { ...staged, id: 'ga-staged-2', label: 'Mine', options: { ...staged.options, seed: 7 }, reference: false };
        settings.variants = [beam, copy];
        settings.runPick = ['ga-staged-2'];
        settings.benchPick = ['beam'];
        saveSettings(settings, store);
        expect(loadSettings(store)).toEqual(settings);
    });

    it('stores an untouched preset as its id, so it follows the code', () => {
        const store = memory();
        saveSettings(defaultSettings(), store);
        expect(JSON.parse(store.data.get('switch-solver')!).list).toEqual(defaultSettings().variants.map(v => v.id));
    });
});
