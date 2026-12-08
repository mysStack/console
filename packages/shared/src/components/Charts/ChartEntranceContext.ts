/*
 * Please refer to the LICENSE file in the root directory of the project.
 * https://github.com/kubesphere/console/blob/master/LICENSE
 */

import { createContext } from 'react';

export const ChartEntranceContext = createContext<'default' | 'brief'>('default');
