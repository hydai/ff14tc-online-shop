# R2 delivery for shop guide media

## Static guides

Publish the guides under `/docs/` as part of the static site. Keep guide
text, page components and media references in Git. Store screenshots and
videos in R2 so replacing them does not grow the repository history.

Loading the storefront should fetch no guide media. Reading a guide should
require no character selection or profile sync. Load screenshots as readers
scroll and fetch animations and videos only when readers choose to play them.

## Publication and caching

Use a dedicated bucket and [custom domain](https://developers.cloudflare.com/r2/buckets/public-buckets/)
for reviewed public media. Keep alternate public endpoints disabled. Exclude
player exports, share codes, account management codes, raw recordings and
draft archives.

Include a content hash in each filename. Set a one-year immutable cache
lifetime only for URLs whose contents never change. Upload new versions
before updating the pages and retain the previous files for rollback.
Check [default cache behavior](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/)
before adding cache rules.

## Hotlink protection

Keep guide pages shareable. Apply a [custom WAF rule](https://developers.cloudflare.com/waf/custom-rules/)
only to the media hostname and path. Cover PNG, GIF, WebP and MP4, including
formats outside [built-in Hotlink Protection](https://developers.cloudflare.com/waf/tools/scrape-shield/hotlink-protection/).
Allow normal guide viewing and direct address-bar navigation. Forum posts
can link to a guide and use the forum's own uploads for inline images.

Browser signals can reduce cross-site embedding. They cannot prevent
downloads or redistribution, so review every file before publication.

## Local browser checks

A local server simulated the proposed policy using Chrome requests from
same-site and cross-site pages. All 13 cases passed. CDN caching and WAF
enforcement still require separate validation.

| Request | Observed outcome | Cases |
| --- | --- | ---: |
| Guide embeds PNG, GIF and MP4, with and without a referrer | Images loaded, video metadata loaded via HTTP 206 | 6 |
| Other site embeds the same files, with and without a referrer | All embeds blocked | 6 |
| Open PNG directly in a fresh navigation | HTTP 200 | 1 |

## Rollout and rollback

1. Verify the dedicated hostname is unused, check the remaining zone rule
   quota and inspect existing skip and cache rules. Validate and enable
   the scoped rule before connecting the hostname to the bucket.
2. Connect the hostname in the R2 custom domains settings. Once TLS is
   active, verify the media type and cache directives. Repeat GETs for the
   same URL at the same edge location and check for
   [`CF-Cache-Status: HIT`](https://developers.cloudflare.com/cache/concepts/cache-responses/).
3. Repeat the browser checks against the public hostname, including an
   external embed after the cache is warm. Check WebP and MP4 seeking as
   well. Verify the storefront and its profile requests remain unchanged.
4. To roll back a guide update, restore its previous media references.
   To stop public delivery, disconnect the dedicated domain and purge the
   affected edge URLs. Previously downloaded browser copies can persist.
