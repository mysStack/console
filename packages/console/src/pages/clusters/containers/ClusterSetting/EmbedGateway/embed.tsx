/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import React from 'react';
import { useParams } from 'react-router-dom';
import ExtensionPageEmbed from '../../../../../components/ExtensionPageEmbed';

const SettingEmbed = ({ component }: { component: string }) => {
  const { cluster } = useParams();

  const url = `//${window.location.host}/consolev3/clusters/${cluster}/gateways/${component}`;

  return <ExtensionPageEmbed url={url} />;
};

export default SettingEmbed;
