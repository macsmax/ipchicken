# ipchicken

ipchicken shows the IP address seen by the server or its trusted reverse proxy. It supports IPv4 and IPv6 and renders the address on the server without calling an external IP lookup service.

## Run locally

With Node.js 22 or later installed, run `npm start` and open <http://127.0.0.1:8080>. A local visit displays `127.0.0.1`. The app has no package dependencies.

## Use from the command line

`curl` and similar tools get plain ASCII text instead of the web page:

```sh
curl https://ipchicken.mongardini.it
curl 'https://ipchicken.mongardini.it/?debug'
```

Adding `?debug` also prints the request headers the server received, including any added by proxies. In the browser, the same headers are under "Show headers", and `?debug` opens that section on load.

## Deploy on prod4

1. Grant the prod4 GitHub app access to this repository and select it as the source for a new prod4 app.
2. Set `BIND_HOST=0.0.0.0` inside the prod4 container so the platform's reverse proxy can reach it. The server reads the port from prod4's `PORT` setting.
3. Confirm how prod4 forwards `X-Forwarded-For`, then set `TRUST_PROXY_HOPS` to the position of the visitor's IP counted from the right. For example, use `1` if the proxy writes the visitor's IP as the rightmost entry. Only enable this setting when all requests reach the app through the trusted proxy chain.
4. Open a prod4 preview and confirm that it shows your public IP before publishing.

| Setting | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | HTTP server port |
| `BIND_HOST` | `127.0.0.1` | Address the HTTP server binds to |
| `TRUST_PROXY_HOPS` | `0` | `0` uses the direct connection address. A positive value selects an entry from the right of `X-Forwarded-For`. |

If the configured header entry is missing or invalid, the page displays `Unavailable`. Responses include `Cache-Control: private, no-store` so browsers and intermediaries do not cache the displayed address.
