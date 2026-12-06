import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
/* eslint-disable @typescript-eslint/no-use-before-define */
import { configMapStore, Icon, secretStore, workloadStore } from '@ks-console/shared';
import { Button, notify } from '@kubed/components';
import { isEqual } from 'lodash';

import { findDuplicateReferences, parseEnvFrom } from './envFrom';
import { readReloaderPolicy } from './reloader';
import {
  getContainerEnvFrom,
  getContainerNames,
  resolveConfigReferenceContainer,
} from './workload';
import type { ConfigReferenceKind, EnvFromReference } from './types';
import { toNameOptions } from './resourceOptions';
import ConfigReferencePreview from './ConfigReferencePreview';
import { useReferencePreviews } from './useReferencePreviews';
import type { ConfigReferenceDraftChange } from './draft';
import {
  autoReloadStyle,
  buttonStyle,
  colors,
  controlStyle,
  linkButtonStyle,
  messageStyle,
  nativeSelectArrowStyle,
  nativeSelectStyle,
  nativeSelectWrapperStyle,
  referenceRowStyle,
  referenceToolbarHintStyle,
  referenceToolbarStyle,
  reloaderKnobEnabledStyle,
  reloaderKnobStyle,
  reloaderSwitchEnabledStyle,
  reloaderSwitchStyle,
  sectionStyle,
} from './styles';

type WorkloadModule = 'deployments' | 'statefulsets' | 'daemonsets';
type NameOption = { label: string; value: string; disabled?: boolean };

interface Props {
  cluster: string;
  namespace: string;
  name: string;
  module: WorkloadModule;
  workloadKind: string;
  containerName?: string;
  /** Names typed into the V3 environment rows, including unsaved edits. */
  manualEnvNames?: string[];
  registerCommit: (commit: () => boolean) => () => void;
  draftSource?: Record<string, any>;
  onApplyDraft?: (change: ConfigReferenceDraftChange) => void;
}

const storeByModule = {
  deployments: workloadStore('deployments'),
  statefulsets: workloadStore('statefulsets'),
  daemonsets: workloadStore('daemonsets'),
} as const;

function NativeSelect({
  options,
  onValueChange,
  ...props
}: Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & {
  options: NameOption[];
  onValueChange?: (value: string) => void;
}) {
  return (
    <div style={nativeSelectWrapperStyle}>
      <select
        {...props}
        style={nativeSelectStyle}
        onChange={event => onValueChange?.(event.target.value)}
      >
        {options.map(option => (
          <option
            key={`${option.value}-${option.label}`}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
      <span aria-hidden="true" style={nativeSelectArrowStyle}>
        ▾
      </span>
    </div>
  );
}

export default function ConfigReferenceInline({
  cluster,
  namespace,
  name,
  module,
  workloadKind,
  containerName: targetContainerName,
  manualEnvNames = [],
  registerCommit,
  draftSource,
  onApplyDraft,
}: Props) {
  const store = storeByModule[module];
  const emptyOption: NameOption = { label: t('CONFIG_REFERENCE_SELECT_RESOURCE'), value: '' };
  const detailQuery = store.useGetDetail({ cluster, namespace, name });
  const source = draftSource || detailQuery.data;
  const [configMaps, setConfigMaps] = useState<NameOption[]>([]);
  const [secrets, setSecrets] = useState<NameOption[]>([]);
  const [resourceLoading, setResourceLoading] = useState(true);
  const [resourceError, setResourceError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const containers = useMemo(() => (source ? getContainerNames(source as any) : []), [source]);
  const selectedContainer = source
    ? resolveConfigReferenceContainer(source as any, targetContainerName)
    : '';

  const initialReferences = useMemo(
    () =>
      source && selectedContainer
        ? parseEnvFrom(getContainerEnvFrom(source as any, selectedContainer))
        : [],
    [source, selectedContainer],
  );
  const original = (source as any)?._originData || source;
  const initialReloaderEnabled = readReloaderPolicy(
    original?.metadata?.annotations || (source as any)?.annotations,
  ).enabled;
  const [references, setReferences] = useState<EnvFromReference[]>(initialReferences);
  const [reloaderEnabled, setReloaderEnabled] = useState(initialReloaderEnabled);

  useEffect(() => {
    setReferences(initialReferences);
    setReloaderEnabled(initialReloaderEnabled);
  }, [initialReferences, initialReloaderEnabled]);

  useEffect(() => {
    let active = true;
    setResourceLoading(true);
    setResourceError(false);
    Promise.all([
      configMapStore.fetchNameListByK8s({ cluster, namespace }),
      secretStore.fetchNameListByK8s({ cluster, namespace }),
    ])
      .then(([maps, names]) => {
        if (!active) return;
        setConfigMaps(toNameOptions(maps));
        setSecrets(toNameOptions(names));
      })
      .catch(() => active && setResourceError(true))
      .finally(() => active && setResourceLoading(false));
    return () => {
      active = false;
    };
  }, [cluster, namespace, reloadKey]);

  // Keys, values and the resulting per-row preview all come from the shared hook,
  // the same one the panel and the summary use.
  const previews = useReferencePreviews(references, cluster, namespace, { manualEnvNames });

  const duplicateIndexes = findDuplicateReferences(references);
  const availableNames = {
    configMap: new Set(configMaps.map(option => option.value)),
    secret: new Set(secrets.map(option => option.value)),
  };
  const unavailableIndexes = references.reduce<number[]>((indexes, reference, index) => {
    if (reference.name && !availableNames[reference.kind].has(reference.name)) indexes.push(index);
    return indexes;
  }, []);

  const updateReference = (index: number, value: Partial<EnvFromReference>) =>
    setReferences(current =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...value } : item)),
    );
  // Native container confirmation is the only local commit. An untouched
  // panel never rewrites envFrom (including optional fields) or blocks a
  // non-reference edit when the resource catalog is unavailable.
  useLayoutEffect(() =>
    registerCommit(() => {
      if (!selectedContainer || !draftSource || !onApplyDraft) return true;
      const changed =
        !isEqual(references, initialReferences) || reloaderEnabled !== initialReloaderEnabled;
      if (!changed) return true;
      const reject = (message: string) => {
        notify.error(t(message));
        return false;
      };
      if (resourceLoading) return reject('CONFIG_REFERENCE_LOADING');
      if (resourceError) return reject('CONFIG_REFERENCE_LOAD_ERROR');
      if (duplicateIndexes.length) return reject('CONFIG_REFERENCE_DUPLICATE');
      if (references.some(reference => !reference.name.trim())) {
        return reject('CONFIG_REFERENCE_NAME_REQUIRED');
      }
      if (unavailableIndexes.length) return reject('CONFIG_REFERENCE_UNAVAILABLE');
      onApplyDraft({ containerName: selectedContainer, references, reloaderEnabled });
      return true;
    }),
  );

  if (!draftSource && detailQuery.isLoading) {
    return (
      <div data-test="config-reference-inline" style={sectionStyle}>
        {t('CONFIG_REFERENCE_LOADING')}
      </div>
    );
  }
  if (!source || (!draftSource && detailQuery.isError)) {
    return (
      <div data-test="config-reference-inline" role="alert" style={sectionStyle}>
        {t('CONFIG_REFERENCE_WORKLOAD_LOAD_ERROR')}
      </div>
    );
  }
  if (!containers.length) {
    return (
      <div data-test="config-reference-inline" role="alert" style={sectionStyle}>
        {t('CONFIG_REFERENCE_NO_CONTAINERS', { kind: workloadKind })}
      </div>
    );
  }
  if (!selectedContainer || !draftSource || !onApplyDraft) {
    return (
      <div data-test="config-reference-inline" role="alert" style={sectionStyle}>
        {t('CONFIG_REFERENCE_CONTAINER_UNAVAILABLE')}
      </div>
    );
  }

  return (
    <section data-test="config-reference-inline" style={sectionStyle}>
      <div style={referenceToolbarStyle}>
        <div>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>{t('CONFIG_REFERENCE')}</div>
          <div style={referenceToolbarHintStyle}>{t('CONFIG_REFERENCE_SECRET_NOTICE')}</div>
        </div>
      </div>
      {resourceLoading && <div style={messageStyle}>{t('CONFIG_REFERENCE_LOADING')}</div>}
      {resourceError && (
        <div role="alert" style={messageStyle}>
          <span>{t('CONFIG_REFERENCE_LOAD_ERROR')}</span>{' '}
          <button
            type="button"
            style={linkButtonStyle}
            onClick={() => setReloadKey(value => value + 1)}
          >
            {t('CONFIG_REFERENCE_RETRY')}
          </button>
        </div>
      )}
      {!resourceLoading && !resourceError && references.length === 0 && (
        <div style={messageStyle}>{t('CONFIG_REFERENCE_EMPTY')}</div>
      )}

      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        {references.map((reference, index) => {
          const options = reference.kind === 'secret' ? secrets : configMaps;
          const duplicate = duplicateIndexes.includes(index);
          const unavailable = unavailableIndexes.includes(index);
          const resourceOptions = [
            ...(unavailable
              ? [{ label: `${reference.name}（不可用）`, value: reference.name, disabled: true }]
              : []),
            emptyOption,
            ...options,
          ];
          return (
            <div key={`${index}-${reference.kind}`}>
              <div style={referenceRowStyle}>
                <NativeSelect
                  aria-label={t('CONFIG_REFERENCE_ARIA_KIND', { index: index + 1 })}
                  value={reference.kind}
                  options={[
                    { label: t('FROM_CONFIGMAP'), value: 'configMap' },
                    { label: t('FROM_SECRET'), value: 'secret' },
                  ]}
                  onValueChange={value =>
                    updateReference(index, {
                      kind: value as ConfigReferenceKind,
                      name: '',
                    })
                  }
                />
                <NativeSelect
                  aria-label={t('CONFIG_REFERENCE_ARIA_RESOURCE', { index: index + 1 })}
                  value={reference.name}
                  options={resourceOptions}
                  disabled={resourceLoading}
                  onValueChange={value => updateReference(index, { name: value })}
                />
                <input
                  aria-label={t('CONFIG_REFERENCE_ARIA_PREFIX', { index: index + 1 })}
                  style={controlStyle}
                  value={reference.prefix || ''}
                  placeholder={t('CONFIG_REFERENCE_PREFIX_PLACEHOLDER')}
                  onChange={event => updateReference(index, { prefix: event.target.value })}
                />
                <Button
                  type="button"
                  className="button-flat button-size-normal has-icon"
                  aria-label={t('CONFIG_REFERENCE_ARIA_REMOVE', { index: index + 1 })}
                  onClick={() =>
                    setReferences(current => current.filter((_, itemIndex) => itemIndex !== index))
                  }
                >
                  <Icon name="trash" />
                </Button>
              </div>
              <ConfigReferencePreview
                kind={reference.kind}
                identity={`${reference.kind}:${reference.name}:${reference.prefix || ''}`}
                preview={previews[index]}
                error={
                  duplicate
                    ? t('CONFIG_REFERENCE_DUPLICATE')
                    : unavailable
                      ? t('CONFIG_REFERENCE_UNAVAILABLE')
                      : undefined
                }
              />
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
        <button
          data-test="config-reference-add"
          type="button"
          className="button button-default button-size-normal"
          style={buttonStyle}
          disabled={resourceLoading || resourceError}
          onClick={() =>
            setReferences(current => [...current, { kind: 'configMap', name: '', prefix: '' }])
          }
        >
          {t('CONFIG_REFERENCE_ADD')}
        </button>
      </div>

      <div style={autoReloadStyle}>
        <div>
          <strong style={{ fontSize: 13, lineHeight: 1.4, fontWeight: 600 }}>
            {t('CONFIG_REFERENCE_AUTO_RELOAD')}
          </strong>
          <div style={{ marginTop: 4, color: colors.textMuted, fontSize: 12, lineHeight: 1.4 }}>
            {t('CONFIG_REFERENCE_AUTO_RELOAD_DESC')}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={reloaderEnabled}
          aria-label={t('CONFIG_REFERENCE_AUTO_RELOAD')}
          onClick={() => setReloaderEnabled(value => !value)}
          style={{ ...reloaderSwitchStyle, ...(reloaderEnabled ? reloaderSwitchEnabledStyle : {}) }}
        >
          <span>
            {t(reloaderEnabled ? 'CONFIG_REFERENCE_ENABLED' : 'CONFIG_REFERENCE_DISABLED')}
          </span>
          <span
            style={{ ...reloaderKnobStyle, ...(reloaderEnabled ? reloaderKnobEnabledStyle : {}) }}
          />
        </button>
      </div>
    </section>
  );
}
