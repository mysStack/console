/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { NativeContainerLogModal } from '../../../../../../components/ContainerLogBridge/NativeContainerLogModal';
import ResourceStatus from '../../../../../../../clusters/components/ResourceStatus';

const Status = () => {
  const { workspace, cluster, namespace } = useParams();
  const [log, setLog] = useState<{ podName: string; containerName: string }>();
  if (!workspace) return <ResourceStatus detailPropsName="DeploymentDetailProps" />;
  return (
    <>
      <ResourceStatus
        detailPropsName="DeploymentDetailProps"
        onOpenContainerLog={(podName, containerName) => setLog({ podName, containerName })}
      />
      {log && (
        <NativeContainerLogModal
          cluster={cluster}
          namespace={namespace}
          podName={log.podName}
          containerName={log.containerName}
          onCancel={() => setLog(undefined)}
        />
      )}
    </>
  );
};

export default Status;
