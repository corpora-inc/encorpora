#!/usr/bin/env node
// A save with every field away from what a new child has, for the acceptance
// check's `reload` rule (../../README.md, "A full save").

console.log(JSON.stringify({ save: { best: 19, rounds: 7 }, mayChange: [] }))
