import { describe, expect, it } from 'vitest';
import { unstable_readConfig } from 'wrangler';

describe('the launch config', () => {
  it('is the preview\'s apart from its name and addresses', () => {
    const preview = unstable_readConfig({ config: 'wrangler.jsonc' });
    const launch = unstable_readConfig({ config: 'wrangler.launch.jsonc' });
    const differs = { name: '', topLevelName: '', routes: [], workers_dev: false, configPath: '', userConfigPath: '' };
    expect({ ...launch, ...differs }).toEqual({ ...preview, ...differs });
    expect([launch.name, launch.workers_dev]).toEqual(['arpely', false]);
    expect(launch.routes).toEqual(['arpely.com', 'www.arpely.com'].map((pattern) => ({ pattern, custom_domain: true })));
  });
});
