/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React from 'react';
import { useCacheStore as useStore } from '@ks-console/shared';
import ExtensionPageEmbed from '../../../../components/ExtensionPageEmbed';

function CustomMonitoring(): JSX.Element {
  const [wujieUrlPrefix] = useStore<string>('wujieUrlPrefix');

  return <ExtensionPageEmbed url={`${wujieUrlPrefix}/custom-monitoring`} />;
}

export default CustomMonitoring;
