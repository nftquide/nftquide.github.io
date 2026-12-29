# nftquide

A checker for ERC-721 and ERC-1155 metadata JSON.

**Use it: https://nftquide.github.io**

- Finds missing or mistyped names, descriptions and images
- Checks attributes, including `display_type`, `max_value` and repeated traits
- Flags http links, gateway links, bare IPFS IDs and `ipfs://ipfs/` mistakes
- Checks `decimals`, `properties`, `localization` and `{id}` for ERC-1155
- Previews the token. Remote images load only when you press the button

Your JSON stays in your browser. There are no dependencies and no tracking.

## Limits

- One token at a time, up to 1 million characters.
- It does not read contracts or check that a linked file exists.
- IPFS IDs get a shape check only.
- When you choose to load an `ipfs://` image it comes from ipfs.io, and `ar://` images come from arweave.net. Those hosts see your IP address.
- Attributes are a marketplace convention, not part of the standards. Check your marketplace's documentation too.

For background, see the companion [NFT guide](https://nftguide.github.io).

## Develop

```sh
npm test     # needs Node 20 or later
npm start    # http://localhost:8000
```

Not affiliated with any marketplace or wallet. Not financial advice.

## License

MIT
