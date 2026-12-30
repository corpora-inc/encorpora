# encorpora.io site

The Next.js site at the root of [encorpora.io](https://encorpora.io), exported as static files.

```sh
npm install
npm run dev      # http://localhost:3000
npm run build    # writes out/
npm run lint
```

`predev` and `prebuild` generate the book catalog and the Dynawalla game list from the repository. [`AGENTS.md`](AGENTS.md) has the product facts, data files and rules for the copy. [`../pages/README.md`](../pages/README.md) says how the whole site is put together and deployed.
