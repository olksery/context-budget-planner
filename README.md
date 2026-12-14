# context-budget-planner

Plan token budgets for a context window from a small INI file. Each section carries `weight`, `min`, and `max`; the allocator fills the window without crossing either bound.

```
node --experimental-strip-types src/cli.ts plan.ini --window 8192
```

Output is CSV on stdout with `section,weight,min,max,tokens,share`.

Tests run with `npm test`.
