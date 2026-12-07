import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
/* eslint-disable @typescript-eslint/no-use-before-define */
import { workloadStore } from '@ks-console/shared';

import {
  getConfigReferenceSummaryPrefix,
  getConfigReferenceSummaryRows,
  getContainerEnvironmentVariableCount,
  type ConfigReferenceSummaryRow,
} from './summary';
import { getContainerEnvFrom, getContainerNames } from './workload';
import ConfigReferencePreview from './ConfigReferencePreview';
import { useReferencePreviews } from './useReferencePreviews';
import {
  summaryHeaderToggleStyle,
  environmentHeadingStyle,
  environmentTitleStyle,
  environmentDescriptionStyle,
  envTabSummaryStyle,
  envTabResourceRowStyle,
  envTabResourceTextStyle,
  envTabToggleStyle,
} from './styles';

type WorkloadModule = 'deployments' | 'statefulsets' | 'daemonsets';

interface Props {
  cluster: string;
  namespace: string;
  name: string;
  module: WorkloadModule;
  containerName?: string;
  /**
   * Position of this block's container card on the page. Used only when
   * `containerName` cannot be matched against the workload's containers.
   */
  containerIndex?: number;
  /**
   * How many container cards the page rendered. The positional fallback below is
   * only safe when there is exactly one card per container.
   */
  containerCount?: number;
  refreshKey: number;
  /**
   * 'dialog' renders under the container editor's action row; 'envTab' is the
   * read-only environment-variables page, where this is the only thing that can
   * show what envFrom actually contributes (that page lists `env` only).
   */
  variant?: 'dialog' | 'envTab';
  draftSource?: Record<string, any>;
  /** Header stays before the untouched V3 env rows, in their collapsible body. */
  environmentHeadingHost?: HTMLElement;
}

const storeByModule = {
  deployments: workloadStore('deployments'),
  statefulsets: workloadStore('statefulsets'),
  daemonsets: workloadStore('daemonsets'),
} as const;

export default function ConfigReferenceSummary({
  cluster,
  namespace,
  name,
  module,
  containerName: targetContainerName,
  containerIndex,
  containerCount,
  refreshKey,
  variant = 'dialog',
  draftSource,
  environmentHeadingHost,
}: Props) {
  const detailQuery = storeByModule[module].useGetDetail({ cluster, namespace, name });
  const source = draftSource || detailQuery.data;
  const { refetch } = detailQuery;
  React.useEffect(() => {
    if (refreshKey > 0) refetch?.();
  }, [refetch, refreshKey]);
  const containerNames = useMemo(() => (source ? getContainerNames(source as any) : []), [source]);
  /**
   * Which container this block describes.
   *
   * Only a name that actually matches the workload's containers is trusted. The
   * positional fallback applies solely when the page rendered exactly one card per
   * container: with init containers it renders more, and matching by position would
   * then put one container's references under another container's heading — worse
   * than showing nothing at all, so an unresolvable card renders nothing.
   */
  const containerName = useMemo(() => {
    if (targetContainerName && containerNames.includes(targetContainerName)) {
      return targetContainerName;
    }
    if (containerCount !== undefined && containerCount === containerNames.length) {
      return containerNames[containerIndex ?? 0] || '';
    }
    return '';
  }, [targetContainerName, containerIndex, containerCount, containerNames]);
  const references = useMemo(
    () =>
      source && containerName
        ? getConfigReferenceSummaryRows({
            envFrom: getContainerEnvFrom(source as any, containerName),
          })
        : [],
    [source, containerName],
  );

  if ((!draftSource && detailQuery.isLoading) || !containerName) {
    return null;
  }
  const envCount = getContainerEnvironmentVariableCount(source, containerName);
  const environmentHeading =
    variant === 'envTab' && environmentHeadingHost
      ? createPortal(<ContainerEnvironmentHeading count={envCount} />, environmentHeadingHost)
      : null;

  return (
    <>
      {environmentHeading}
      <ReferenceRows
        references={references}
        cluster={cluster}
        namespace={namespace}
        variant={variant}
      />
    </>
  );
}

/** Shared heading for the V3 compatibility portal and the native container card. */
export function ContainerEnvironmentHeading({ count }: { count: number }) {
  return (
    <section data-test="environment-variable-section-heading" style={environmentHeadingStyle}>
      <h3 style={environmentTitleStyle}>
        <span>{t('ENVIRONMENT_VARIABLE_PL')}</span>
        <span style={{ ...environmentDescriptionStyle, margin: 0 }}>
          {t('CONFIG_REFERENCE_ENV_TOTAL', { count })}
        </span>
      </h3>
      <p style={environmentDescriptionStyle}>{t('CONFIG_REFERENCE_ENV_SECTION_DESC')}</p>
      {count === 0 && (
        <p style={{ ...environmentDescriptionStyle, marginTop: 12 }}>
          {t('CONFIG_REFERENCE_ENV_EMPTY')}
        </p>
      )}
    </section>
  );
}

/**
 * Native views already own the exact selected container. Do not refetch a
 * workload or use positional matching / a DOM portal for its read-only refs.
 * Includes init containers and uses the same preview implementation as edit.
 */
export function ContainerConfigReferenceSummary({
  container,
  cluster,
  namespace,
}: {
  container: Record<string, any>;
  cluster: string;
  namespace: string;
}) {
  const references = useMemo(() => getConfigReferenceSummaryRows(container), [container.envFrom]);
  const manualEnvNames = useMemo(
    () =>
      (Array.isArray(container.env) ? container.env : []).map(item => item?.name).filter(Boolean),
    [container.env],
  );
  return (
    <ReferenceRows
      references={references}
      cluster={cluster}
      namespace={namespace}
      variant="envTab"
      manualEnvNames={manualEnvNames}
    />
  );
}

function ReferenceRows({
  references,
  cluster,
  namespace,
  variant,
  manualEnvNames,
}: {
  references: ConfigReferenceSummaryRow[];
  cluster: string;
  namespace: string;
  variant: 'dialog' | 'envTab';
  manualEnvNames?: string[];
}) {
  const previews = useReferencePreviews(references, cluster, namespace, { manualEnvNames });
  const [expandedRows, setExpandedRows] = useState<Record<number, boolean>>({});
  if (!references.length) return null;

  const total = previews.reduce(
    (sum, preview) => sum + (preview.resolved ? preview.names.length : 0),
    0,
  );
  const unresolved = previews.filter(preview => !preview.resolved).length;
  const allExpanded = references.every((_, index) => expandedRows[index]);
  const toggleAll = () => {
    const next = !allExpanded;
    const state: Record<number, boolean> = {};
    references.forEach((_, index) => {
      state[index] = next;
    });
    setExpandedRows(state);
  };

  return (
    <>
      <div
        data-test="config-reference-summary"
        style={variant === 'envTab' ? envTabSummaryStyle : summaryStyle}
        // The native V3 card toggles on bubbled clicks, not just its heading.
        // Expanding a reference preview must not also close the entire container.
        onClick={event => event.stopPropagation()}
      >
        <div style={{ ...titleStyle, fontWeight: 600 }}>
          <span>{t('CONFIG_REFERENCE')}</span>
          <span style={totalStyle}>
            {total > 0 ? t('CONFIG_REFERENCE_TOTAL', { count: total }) : ''}
            {unresolved > 0
              ? ` · ${t('CONFIG_REFERENCE_TOTAL_PARTIAL', { count: unresolved })}`
              : ''}
          </span>
          <span style={{ flex: 1 }} />
          <button
            type="button"
            aria-expanded={allExpanded}
            style={variant === 'envTab' ? envTabToggleStyle : summaryHeaderToggleStyle}
            onClick={toggleAll}
          >
            {allExpanded ? t('CONFIG_REFERENCE_COLLAPSE_ALL') : t('CONFIG_REFERENCE_EXPAND_ALL')}
          </button>
        </div>
        {references.map((reference, index) => (
          <div key={`${reference.kind}-${reference.name}-${index}`} style={rowWrapperStyle}>
            <div style={variant === 'envTab' ? envTabResourceRowStyle : rowStyle}>
              <span style={variant === 'envTab' ? envTabResourceTextStyle : kindStyle}>
                {t(reference.label)}
              </span>
              <span style={variant === 'envTab' ? envTabResourceTextStyle : nameStyle}>
                {reference.name}
                {variant === 'envTab' && getConfigReferenceSummaryPrefix(reference) && (
                  <span style={{ ...prefixStyle, display: 'block' }}>
                    {t('CONFIG_REFERENCE_PREFIX_LABEL', { prefix: reference.prefix })}
                  </span>
                )}
              </span>
              {variant !== 'envTab' && getConfigReferenceSummaryPrefix(reference) && (
                <span style={prefixStyle}>{getConfigReferenceSummaryPrefix(reference)}</span>
              )}
            </div>
            <ConfigReferencePreview
              kind={reference.kind}
              identity={`${reference.kind}:${reference.name}:${reference.prefix || ''}`}
              preview={previews[index]}
              showValues
              nested={variant === 'envTab'}
              expanded={!!expandedRows[index]}
              onExpandedChange={next => setExpandedRows(current => ({ ...current, [index]: next }))}
            />
          </div>
        ))}
        {variant === 'envTab' && total === 0 && unresolved === 0 && (
          <div style={hintStyle}>{t('CONFIG_REFERENCE_PREVIEW_EMPTY')}</div>
        )}
      </div>
    </>
  );
}

const summaryStyle: React.CSSProperties = {
  display: 'grid',
  gap: 8,
  marginTop: 12,
};

const titleStyle: React.CSSProperties = {
  display: 'flex',
  gap: 12,
  alignItems: 'center',
  color: '#36435c',
  fontSize: 13,
  fontWeight: 700,
  textAlign: 'left',
};

const totalStyle: React.CSSProperties = {
  color: '#55bc8a',
  fontSize: 12,
  fontWeight: 600,
};

const hintStyle: React.CSSProperties = {
  color: '#9aa7b8',
  fontSize: 12,
  textAlign: 'left',
};

const rowWrapperStyle: React.CSSProperties = { display: 'grid', gap: 2 };

const rowStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '130px minmax(0, 1fr) minmax(120px, 0.6fr)',
  gap: 8,
  alignItems: 'center',
  minHeight: 40,
  padding: '0 12px',
  border: '1px solid #c8d3e1',
  borderRadius: 100,
  background: '#eff4f9',
  color: '#36435c',
  fontSize: 12,
  fontWeight: 600,
  textAlign: 'left',
};

const kindStyle: React.CSSProperties = { color: '#53657d', textAlign: 'left' };
const nameStyle: React.CSSProperties = {
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  textAlign: 'left',
};
const prefixStyle: React.CSSProperties = { color: '#7b8ba4', textAlign: 'left' };
