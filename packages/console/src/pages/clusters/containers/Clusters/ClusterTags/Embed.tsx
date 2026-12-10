/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React from 'react';
import ExtensionPageEmbed from '../../../../../components/ExtensionPageEmbed';

export default function Embed() {
  const url = `//${window.location.host}/consolev3/clusters/tags`;
  return <ExtensionPageEmbed url={url} />;
}
