import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import yaml from 'js-yaml';

import { hasClusterExtensionModule } from './checker';
import { checkNavItem, hasClusterModule } from './nav';

function fixture() {
  const globals = {
    config: {},
    ksConfig: {
      multicluster: { hostClusterName: 'host' },
      'whizard-monitoring': true,
      'whizard-alerting': true,
      enabledExtensionModulesStatus: {
        'whizard-monitoring': { clusterSchedulingStatuses: { host: false, member: false } },
        'whizard-alerting': { clusterSchedulingStatuses: {} },
        gateway: { clusterSchedulingStatuses: { host: false, member: true } },
      },
    },
  };
  (globalThis as any).globals = globals;
  return globals;
}

test('enabled basic host monitoring remains accessible despite stale agent status', () => {
  const globals = fixture();
  assert.equal(hasClusterExtensionModule('host', 'whizard-monitoring'), true);
  assert.equal(hasClusterModule('host', 'whizard-monitoring'), true);
  assert.equal(hasClusterModule('host', 'whizard-alerting'), false);
  assert.equal(
    globals.ksConfig.enabledExtensionModulesStatus['whizard-monitoring'].clusterSchedulingStatuses
      .host,
    false,
  );
});

test('basic monitoring availability preserves member cluster and unrelated module checks', () => {
  const globals = fixture();
  assert.equal(hasClusterModule('member', 'whizard-monitoring'), false);
  assert.equal(hasClusterModule('member', 'whizard-alerting'), false);
  assert.equal(hasClusterModule('host', 'gateway'), false);
  assert.equal(hasClusterModule('member', 'gateway'), true);
  globals.ksConfig['whizard-monitoring'] = false;
  globals.ksConfig['whizard-alerting'] = false;
  assert.equal(hasClusterModule('host', 'whizard-monitoring'), false);
  assert.equal(hasClusterModule('host', 'whizard-alerting'), false);
});

test('normal cluster navigation exposes built-in monitoring with its original permissions', () => {
  fixture();
  const config = yaml.load(
    readFileSync(resolve(__dirname, '../../../../server/configs/config.yaml'), 'utf8'),
  ) as any;
  const menu = config.client.clusterNavs.children.find(
    (item: any) => item.name === 'monitoring-alerting',
  );
  const visible = (allowed: string[]) =>
    menu.children
      .map((item: any) => ({ ...item, cluster: 'host' }))
      .filter((item: any) => checkNavItem(item, ({ module }: any) => allowed.includes(module)))
      .map((item: any) => item.name);
  assert.deepEqual(visible(['monitoring']), ['monitor-cluster', 'monitor-resource']);
  assert.deepEqual(visible(['alerts', 'rulegroups']), []);
  assert.deepEqual(visible([]), []);
});

test('project custom monitoring is available through navigation with its own permission', () => {
  const globals = fixture();
  const config = yaml.load(
    readFileSync(resolve(__dirname, '../../../../server/configs/config.yaml'), 'utf8'),
  ) as any;
  const menu = config.client.projectNavs.children.find((item: any) => item.name === 'monitoring');
  const visible = (allowed: string[]) =>
    menu.children
      .map((item: any) => ({ ...item, cluster: 'host' }))
      .filter((item: any) => checkNavItem(item, ({ module }: any) => allowed.includes(module)))
      .map((item: any) => item.name);
  assert.deepEqual(visible(['custom-monitoring']), ['custom-monitoring']);
  assert.deepEqual(visible([]), []);
  globals.ksConfig['whizard-monitoring'] = false;
  assert.deepEqual(visible(['custom-monitoring']), []);
});

test('disabled telemetry remains hidden even if a stale cluster installation record remains', () => {
  const globals = fixture();
  globals.ksConfig.enabledExtensionModulesStatus[
    'whizard-monitoring'
  ].clusterSchedulingStatuses.host = true;
  globals.ksConfig['whizard-monitoring'] = false;
  assert.equal(hasClusterModule('host', 'whizard-monitoring'), false);
});

test('uninstalled telemetry is hidden in both the host and member clusters', () => {
  const globals = fixture();
  delete (globals.ksConfig as Record<string, any>)['whizard-monitoring'];
  delete (globals.ksConfig as Record<string, any>)['whizard-alerting'];
  for (const cluster of ['host', 'member']) {
    assert.equal(hasClusterModule(cluster, 'whizard-monitoring'), false);
    assert.equal(hasClusterModule(cluster, 'whizard-alerting'), false);
  }
});

test('only the alerting extension registers project and cluster alert links', () => {
  const config = yaml.load(
    readFileSync(resolve(__dirname, '../../../../server/configs/config.yaml'), 'utf8'),
  ) as any;
  for (const [scope, parent] of [
    ['projectNavs', 'monitoring'],
    ['clusterNavs', 'monitoring-alerting'],
  ]) {
    const menu = config.client[scope].children.find((item: any) => item.name === parent);
    assert.deepEqual(
      menu.children.filter((item: any) => ['alerts', 'alert-rules'].includes(item.name)),
      [],
    );
    assert.ok(menu.children.some((item: any) => item.name === 'custom-monitoring'));
  }
});

test('registered alert links require installation in the selected cluster and separate view permissions', () => {
  const { ksConfig } = fixture();
  const status: Record<string, boolean> =
    ksConfig['enabledExtensionModulesStatus']['whizard-alerting'].clusterSchedulingStatuses;
  const visible = (cluster: string, allowed = ['alerts', 'rulegroups']) =>
    [{ name: 'alerts' }, { name: 'alert-rules', authKey: 'rulegroups' }]
      .filter(item =>
        checkNavItem(
          { ...item, cluster, clusterModule: 'whizard-alerting' },
          ({ module, action }) => action === 'view' && allowed.includes(module),
        ),
      )
      .map(item => item.name);
  status.member = true;
  assert.deepEqual(visible('host'), []);
  assert.deepEqual(visible('member'), ['alerts', 'alert-rules']);
  status.host = false;
  assert.deepEqual(visible('host'), []);
  status.host = true;
  assert.deepEqual(visible('host', ['rulegroups']), ['alert-rules']);
  assert.deepEqual(visible('host', ['alerts']), ['alerts']);
  assert.deepEqual(visible('host', []), []);
  ksConfig['whizard-alerting'] = false;
  assert.deepEqual(visible('host'), []);
  assert.deepEqual(visible('member'), []);
});
