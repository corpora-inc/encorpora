# ui/own

A product takes the house's parts ([`../parts`](../parts/README.md)). This check stops a change that makes its own again, and says
which part to take. It reads the source, needs nothing installed, and runs on every pull request, in the `hygiene` job.

    node ui/own/own.mjs                    what your change adds, before or after the commit
    node ui/own/own.mjs --list             what each product still makes by hand
    node ui/own/own.mjs --list AMP         the same, place by place
    node ui/own/own.mjs --base A --head B  a change already made

It says, for example:

    own: amp/src/web/features/market/Visit.module.css:105  font-size: 12px
         a type size of its own. Take a step of the type scale, var(--ui-text-...) or the product's own token for it.

## What it stops

| Rule | A change adds | Take | Let pass |
|---|---|---|---|
| `scroller` | a region that scrolls up and down | `AppShell`, `Sheet`, `Dialog` | sideways alone; `pre`, `code`, `textarea` |
| `bar` | `position: fixed` or `sticky` | `AppShell`'s `top` and `foot`, `Toast`, `Sheet` | `th` and `thead` |
| `type-size` | a type size written as a number, or a token defined as one | a step of the type scale | `em` and `%`; words in a drawing; paper; 16 px as the floor in `max()` |
| `edge` | an edge of 2 px or more down the left side, thicker than the others | a wash | a divider of 1 px; a frame; a triangle |
| `modal` | `role="dialog"`, `<dialog>`, a dialog library | `Dialog`, `Sheet` | |
| `browser-dialog` | `alert`, `confirm`, `prompt` | `Dialog`, `Toast` | a function of the file's own by that name |
| `spinner` | something that turns for ever while you wait | `Button`'s `busy`; for a screen, the place of what is coming | |
| `scroll-bar` | a scroll bar styled by hand | the house's | one that is hidden |
| `viewport` | `height: 100dvh`, `visualViewport` | `AppShell`, `--ui-view`, `--ui-keyboard` | `min-height` |

It reads stylesheets, `<style>`, strings that hold a stylesheet, `style={{ }}`, objects typed `CSSProperties`, `element.style`, and class
lists in `class`, `className`, `cn()` and its like.

It judges only what a change **adds**, against the commit where the branch left `main`. A file moved, a class renamed, a value edited in
its block, a line reformatted: nothing is added. One taken away and another of its kind written in the same file is let pass, since the
file has no more than it had. So nothing here lists what each product had on the first day: it is in git, and nobody keeps it up.

## When the house has no part for it

1. Extend the library: a part is made once, with a demo page, and every product gets it.
2. If this one is different in kind (a map that pans in its own frame), say why, beside it: the rule's name, and the reason in three
   words or more.

       .map { overflow: auto; } /* ui-own scroller: the map pans in its own frame */

   On the line itself, on the line above, or above the block.

## Which files

[`house.json`](../../house.json) at the top of the repository: `products`, each with its directories, and `not`, what is no interface,
with the reason (a game's own world, a drawing, mail, paper). A file no product names is counted as `other` and held all the same, so a
new product is held from its first day. Tests, scripts, tools and files marked `@generated` are not read. Another repository keeps its
own `house.json` and runs this with `--root`. It needs the history back to where the branch left `main`.

## What it does not see

It reads text and does not run it: a class name put together in code, a size worked out at run time, a coloured edge drawn as a thin
box. What has to be seen on a screen is judged there, by [`../check`](../check/README.md).
