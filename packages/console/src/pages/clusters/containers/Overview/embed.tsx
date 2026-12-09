/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React from 'react';
import { useParams } from 'react-router-dom';
import WujieReact from 'wujie-react';

export default function Embed() {
  const { cluster } = useParams<'cluster'>();

  const url = `//${window.location.host}/consolev3/clusters/${cluster}/overview`;

  // A separate sandbox keeps the overview bundle out of the persistent workload editor.
  return (
    <WujieReact
      key={cluster}
      name="clusterOverview"
      props={{ name: 'clusterOverview' }}
      width="100%"
      height="100%"
      url={url}
      sync={false}
    />
  );
}
