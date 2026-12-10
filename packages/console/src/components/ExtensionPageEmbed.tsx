import React from 'react';
import WujieReact from 'wujie-react';

// These pages use the bundled 4.1 cluster management and extension API contracts.
// Mount their matching runtime on entry, independently of the workload editor.
export default function ExtensionPageEmbed({ url }: { url: string }) {
  return (
    <WujieReact
      key={url}
      name="extensionPage"
      props={{ name: 'extensionPage' }}
      width="100%"
      height="100%"
      url={url}
      sync={false}
    />
  );
}
