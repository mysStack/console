/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React from 'react';
import { useParams } from 'react-router-dom';
import ExtensionPageEmbed from '../../../../../components/ExtensionPageEmbed';

export default function CustomMonitoring() {
  const params: Record<string, any> = useParams();
  const { cluster } = params;

  const url = `//${window.location.host}/consolev3/clusters/${cluster}/custom-monitoring`;
  return <ExtensionPageEmbed url={url} />;
}
