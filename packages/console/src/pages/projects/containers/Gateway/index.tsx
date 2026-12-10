/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React from 'react';
import ExtensionPageEmbed from '../../../../components/ExtensionPageEmbed';
import { useCacheStore as useStore } from '@ks-console/shared';

function Gateway(): JSX.Element {
  const [wujieUrlPrefix] = useStore<string>('wujieUrlPrefix');

  return <ExtensionPageEmbed url={`${wujieUrlPrefix}/gateways`} />;
}

export default Gateway;
