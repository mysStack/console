import React from 'react';
import WujieReact from 'wujie-react';

// These extension pages use the 4.1 gateway and dashboard API contracts.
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
