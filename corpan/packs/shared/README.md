# shared

Code the Corpán app and its packs have in common, one directory per concern. They import it by path (`@shared/<name>` in `corpan-app`, `../shared/<name>` in a pack). `capabilities/` is a set of packages with their own manifests.

A change here reaches the app and every pack that imports it.
