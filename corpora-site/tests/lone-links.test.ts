import assert from "node:assert/strict";
import test from "node:test";
import { markLoneLinks } from "../src/lone-links.js";

test("a link that stands alone is marked, one in a sentence or with a class is not", () => {
  const marked = (html: string) => (markLoneLinks(html).match(/data-lone/g) ?? []).length;
  assert.equal(marked('<p><a href="/a">One</a></p><ul><li><a href="/b">Two <em>x</em></a></li></ul>'), 2);
  assert.equal(marked('<div class="actions"><a href="/a">One</a><a href="/b">Two</a></div>'), 2);
  assert.equal(marked('<p>Read <a href="/a">this</a>.</p><p><a href="/a">This</a> is it.</p><p><strong>So</strong><a href="/a">this</a></p>'), 0);
  assert.equal(marked('<p><a class="button" href="/a">One</a></p>'), 0);
});
