const compression = require('compression');
const connect = require('koa-connect');
const onHeaders = require('on-headers');
const { extensionAssetHints } = require('../libs/extensionAssetHints');

module.exports = (ctx, next) => {
  let upstreamEncoding;
  const originalUrl = ctx.url;
  const compress = connect(
    compression({
      threshold: 2048,
      filter(req, res) {
        upstreamEncoding = res.getHeader('Content-Encoding');
        extensionAssetHints.observe(originalUrl, {
          status: res.statusCode,
          contentType: res.getHeader('Content-Type'),
          contentLength: res.getHeader('Content-Length'),
          encoding: upstreamEncoding,
          range: res.getHeader('Content-Range'),
          cacheControl: res.getHeader('Cache-Control'),
          vary: res.getHeader('Vary'),
          setCookie: res.getHeader('Set-Cookie'),
        });
        // Range offsets describe original bytes; bodyless statuses cannot be encoded.
        return (
          !res.getHeader('Content-Range') &&
          ![204, 205, 304].includes(res.statusCode) &&
          compression.filter(req, res)
        );
      },
    }),
  );
  // Register before compression: this runs after its encoding decision, before
  // headers are sent. A transformed representation cannot keep a strong ETag.
  onHeaders(ctx.res, function () {
    const etag = this.getHeader('ETag');
    if (
      (!upstreamEncoding || upstreamEncoding === 'identity') &&
      this.getHeader('Content-Encoding') &&
      typeof etag === 'string' &&
      !etag.startsWith('W/')
    ) {
      this.setHeader('ETag', `W/${etag}`);
    }
  });
  return compress(ctx, next);
};
