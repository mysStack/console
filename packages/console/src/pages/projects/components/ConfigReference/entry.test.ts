import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { getConfigReferencePath } from './path';

test('builds a project workload config-reference path', () => {
  assert.equal(
    getConfigReferencePath({
      workspace: 'dev-workspace',
      cluster: 'host',
      namespace: 'dev-wes',
      module: 'deployments',
      name: 'wes-v2-server',
    }),
    '/dev-workspace/clusters/host/projects/dev-wes/deployments/wes-v2-server/config-reference',
  );
});

test('工作台 Wujie 在宿主 document 拦截编辑设置，避免下拉菜单门户漏掉配置引用', () => {
  const src = readFileSync(join(__dirname, 'entry.tsx'), 'utf8');
  assert.match(src, /getConfigReferenceNativeEditRoots\(/);
  assert.match(src, /installConfigReferenceNativeEdit\(document/);
});

test('原生集群详情只绑 consolev3 iframe，避免工具箱 iframe 拖死环境变量页', () => {
  const src = readFileSync(join(__dirname, 'entry.tsx'), 'utf8');
  assert.match(src, /getConfigReferenceWujieAppWindow\(document\)/);
  assert.doesNotMatch(src, /document\.querySelectorAll\('iframe'\)/);
});

test('环境变量页用已有卡片扫描扫全部 Wujie 根，不只扫编辑表单根', () => {
  const src = readFileSync(join(__dirname, 'entry.tsx'), 'utf8');
  assert.match(src, /resolveConfigReferenceEnvRoot\(collectRoots\(\)\)/);
  assert.match(src, /findConfigReferenceEnvSections\(envRoot\)/);
});

test('工作台 Wujie alive 复用实例时 activated 也要挂配置引用桥', () => {
  const files = [
    join(__dirname, '../../containers/Deployments/Detail/index.tsx'),
    join(__dirname, '../../containers/DaemonSets/Detail/index.tsx'),
    join(__dirname, '../../containers/StatefulSets/Detail/index.tsx'),
  ];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    assert.match(src, /activated=\{/, `${file} must bind the bridge on Wujie activated`);
  }
  const deployment = readFileSync(
    join(__dirname, '../../containers/Deployments/Detail/index.tsx'),
    'utf8',
  );
  assert.match(deployment, /afterMount\(appWindow\)/);
});

test('按需动作实例关闭后释放桥接，新会话只在当前 Actions 就绪时绑定', () => {
  const src = readFileSync(join(__dirname, 'entry.tsx'), 'utf8');
  const afterActionMount = src.slice(
    src.indexOf('const afterActionMount'),
    src.indexOf('const afterUnmount'),
  );
  const finishSession = src.slice(
    src.indexOf('const finishSession'),
    src.indexOf('openEditorRef.current = async'),
  );
  const openEditor = src.slice(
    src.indexOf('openEditorRef.current = async'),
    src.indexOf('const draftSource'),
  );
  assert.match(afterActionMount, /bindRoot\(appWindow, 'consoleV3Actions'\)/);
  assert.match(finishSession, /cleanup\(\)/);
  assert.match(finishSession, /setTimeout\(/);
  assert.match(finishSession, /!sessionRef.current && mainWindowRef.current/);
  assert.match(openEditor, /openMainWorkloadEditor/);
  assert.match(openEditor, /if \(preferMain && mainWindow\)/);
  assert.match(openEditor, /bindRoot\(mainWindow, 'consolev3', true\)/);
  assert.match(openEditor, /actions.open\(params\)/);
  assert.match(src, /closeMainEditorRef.current\?\.\(\)/);
  assert.doesNotMatch(src, /actionWindowRef/);
});

test('managed editor mounts without an activation step or modal summary', () => {
  const src = readFileSync(join(__dirname, 'entry.tsx'), 'utf8');
  assert.match(src, /host.dataset.test = 'config-reference-inline-host'/);
  assert.doesNotMatch(src, /injectConfigReferenceEntry\(/);
  assert.doesNotMatch(src, /variant="dialog"/);
  assert.match(src, /variant="envTab"/);
});

test('validates reference edits before native confirmation and stages only after it closes', () => {
  const src = readFileSync(join(__dirname, 'entry.tsx'), 'utf8');
  assert.match(src, /inlineCommitRef.current && !inlineCommitRef.current\(\)/);
  assert.match(src, /event.stopImmediatePropagation\(\)/);
  assert.match(src, /if \(!current && containerIntent === 'confirm'\) \{/);
  assert.match(src, /session.stage\(change\)/);
  const editor = readFileSync(join(__dirname, 'ConfigReferenceInline.tsx'), 'utf8');
  assert.ok(
    editor.indexOf('references.map((reference') <
      editor.indexOf('data-test="config-reference-add"'),
  );
  assert.doesNotMatch(editor, /CONFIG_REFERENCE_SAVE'\)/);
});
